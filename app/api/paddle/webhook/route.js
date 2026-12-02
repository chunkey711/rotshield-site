import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase-admin';
import { verifyPaddleSignature, getPaddleTransaction } from '@/lib/paddle';
import { sendWelcomeEmail } from '@/lib/resend';

// POST /api/paddle/webhook/
// Handles Paddle webhook events
// Only processes transaction.completed with custom_data.app === 'rotshield' and origin === 'web'
export async function POST(request) {
  const startTime = Date.now();

  try {
    // Read raw body for signature verification
    const rawBody = await request.text();
    const signature = request.headers.get('Paddle-Signature');
    const webhookSecret = process.env.PADDLE_WEBHOOK_SECRET;

    if (!webhookSecret) {
      console.error('PADDLE_WEBHOOK_SECRET not configured');
      return NextResponse.json({ error: 'Server misconfigured' }, { status: 500 });
    }

    // Verify signature
    if (!verifyPaddleSignature(signature, rawBody, webhookSecret)) {
      console.warn('Invalid Paddle webhook signature');
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    // Parse the event
    const event = JSON.parse(rawBody);
    const eventType = event.event_type;
    const data = event.data;

    // Only handle transaction.completed for Rotshield web purchases
    if (eventType !== 'transaction.completed') {
      console.log(`Ignoring event type: ${eventType}`);
      return NextResponse.json({ received: true });
    }

    const customData = data.custom_data || {};
    if (customData.app !== 'rotshield' || data.origin !== 'web') {
      console.log('Ignoring non-Rotshield or non-web transaction');
      return NextResponse.json({ received: true });
    }

    const rcAppUserId = customData.rc_app_user_id;
    if (!rcAppUserId) {
      console.warn('transaction.completed missing rc_app_user_id in custom_data');
      return NextResponse.json({ received: true });
    }

    const transactionId = data.id;
    console.log(`Processing transaction.completed: ${transactionId} for lead ${rcAppUserId}`);

    const supabase = createAdminClient();

    // Step 1: Find lead by rc_app_user_id (which is lead.id)
    const { data: lead, error: leadError } = await supabase
      .from('leads')
      .select('*')
      .eq('id', rcAppUserId)
      .single();

    if (leadError || !lead) {
      console.warn(`Lead not found for rc_app_user_id: ${rcAppUserId}`);
      // Return 200 so Paddle doesn't retry - the lead doesn't exist
      return NextResponse.json({ received: true });
    }

    // Step 2: Get customer email from Paddle transaction
    let customerEmail;
    try {
      const txnDetails = await getPaddleTransaction(transactionId);
      customerEmail = txnDetails.data?.customer?.email;
    } catch (err) {
      console.error('Failed to fetch transaction from Paddle:', err);
      return NextResponse.json({ error: 'Failed to fetch transaction' }, { status: 500 });
    }

    if (!customerEmail) {
      console.error('No customer email in transaction');
      return NextResponse.json({ error: 'No customer email' }, { status: 500 });
    }

    // Step 3: Create or update Supabase user
    // Check if user with this email already exists
    const { data: existingUsers } = await supabase.auth.admin.listUsers();
    const existingUser = existingUsers?.users?.find(
      (u) => u.email?.toLowerCase() === customerEmail.toLowerCase()
    );

    let userId;
    if (existingUser) {
      // Update existing user's app_metadata with new rc_app_user_id
      // Last purchase wins
      const { error: updateError } = await supabase.auth.admin.updateUserById(
        existingUser.id,
        {
          app_metadata: {
            ...existingUser.app_metadata,
            rc_app_user_id: rcAppUserId,
          },
        }
      );

      if (updateError) {
        console.error('Failed to update user:', updateError);
        return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
      }
      userId = existingUser.id;
      console.log(`Updated existing user ${userId} with rc_app_user_id ${rcAppUserId}`);
    } else {
      // Create new user with email_confirm: true
      const { data: newUser, error: createError } = await supabase.auth.admin.createUser({
        email: customerEmail,
        email_confirm: true,
        app_metadata: {
          rc_app_user_id: rcAppUserId,
        },
      });

      if (createError) {
        console.error('Failed to create user:', createError);
        return NextResponse.json({ error: 'Failed to create user' }, { status: 500 });
      }
      userId = newUser.user.id;
      console.log(`Created new user ${userId} with rc_app_user_id ${rcAppUserId}`);
    }

    // Step 4: Mark lead as purchased
    const { error: updateLeadError } = await supabase
      .from('leads')
      .update({
        purchased_at: new Date().toISOString(),
        paddle_customer_id: data.customer_id,
        paddle_subscription_id: data.subscription_id,
        paddle_transaction_id: transactionId,
        user_id: userId,
      })
      .eq('id', rcAppUserId);

    if (updateLeadError) {
      console.error('Failed to update lead:', updateLeadError);
      return NextResponse.json({ error: 'Failed to update lead' }, { status: 500 });
    }

    // Step 5: Send welcome email (idempotent via Resend key)
    // Only send if not already sent
    if (!lead.welcome_sent_at) {
      try {
        await sendWelcomeEmail(rcAppUserId, customerEmail);

        // Mark welcome email as sent
        await supabase
          .from('leads')
          .update({ welcome_sent_at: new Date().toISOString() })
          .eq('id', rcAppUserId);

        console.log(`Welcome email sent to ${customerEmail}`);
      } catch (err) {
        console.error('Failed to send welcome email:', err);
        // Don't fail the webhook - email can be resent manually
      }
    }

    // Step 6: Placeholder for Conversions API (#67)
    // TODO: Send purchase event to Facebook Conversions API

    const duration = Date.now() - startTime;
    console.log(`Webhook processed in ${duration}ms`);

    // Must respond within 5 seconds or Paddle will retry
    if (duration > 4000) {
      console.warn(`Webhook took ${duration}ms, close to timeout`);
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error('Error in Paddle webhook:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
