import { NextResponse } from 'next/server';
import { createAdminClient, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '@/lib/supabase-admin';
import { createClient } from '@supabase/supabase-js';
import { cancelPaddleSubscription, createPaddlePortalSession } from '@/lib/paddle';
import { clearRevenueCatEmail } from '@/lib/revenuecat';

// POST /api/account/delete/
// Deletes the authenticated user's account
// Requires Authorization: Bearer <access_token>
export async function POST(request) {
  try {
    // Get access token from Authorization header
    const authHeader = request.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Missing or invalid Authorization header' },
        { status: 401 }
      );
    }

    const accessToken = authHeader.slice(7);

    // Verify the token and get user
    // Create a client with the user's access token
    const supabaseUser = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      global: {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    });

    const { data: { user }, error: authError } = await supabaseUser.auth.getUser();

    if (authError || !user) {
      console.error('Auth error:', authError);
      return NextResponse.json({ error: 'Invalid or expired token' }, { status: 401 });
    }

    const userId = user.id;
    const rcAppUserId = user.app_metadata?.rc_app_user_id;

    console.log(`Deleting account for user ${userId}, rc_app_user_id: ${rcAppUserId}`);

    const supabaseAdmin = createAdminClient();

    // Find leads for this user
    const { data: leads } = await supabaseAdmin
      .from('leads')
      .select('paddle_customer_id, paddle_subscription_id')
      .eq('user_id', userId);

    // Track Paddle customer ID for portal link
    let paddleCustomerId = null;
    let portalUrl = null;

    // Cancel Paddle subscriptions at end of billing period
    if (leads && leads.length > 0) {
      for (const lead of leads) {
        if (lead.paddle_subscription_id) {
          try {
            await cancelPaddleSubscription(lead.paddle_subscription_id);
            console.log(`Cancelled subscription ${lead.paddle_subscription_id}`);
          } catch (err) {
            // Subscription might already be cancelled
            console.warn(`Failed to cancel subscription ${lead.paddle_subscription_id}:`, err.message);
          }
        }
        if (lead.paddle_customer_id) {
          paddleCustomerId = lead.paddle_customer_id;
        }
      }
    }

    // Create Paddle portal session for user to manage subscription
    if (paddleCustomerId) {
      try {
        const portalSession = await createPaddlePortalSession(paddleCustomerId);
        portalUrl = portalSession.data?.urls?.general;
      } catch (err) {
        console.warn('Failed to create portal session:', err.message);
      }
    }

    // Clear $email in RevenueCat (keep revenue history)
    if (rcAppUserId) {
      try {
        await clearRevenueCatEmail(rcAppUserId);
        console.log(`Cleared email in RevenueCat for ${rcAppUserId}`);
      } catch (err) {
        console.warn('Failed to clear RevenueCat email:', err.message);
      }
    }

    // Delete leads for this user
    const { error: deleteLeadsError } = await supabaseAdmin
      .from('leads')
      .delete()
      .eq('user_id', userId);

    if (deleteLeadsError) {
      console.error('Failed to delete leads:', deleteLeadsError);
      // Continue anyway - user deletion is more important
    }

    // Delete the Supabase user
    const { error: deleteUserError } = await supabaseAdmin.auth.admin.deleteUser(userId);

    if (deleteUserError) {
      console.error('Failed to delete user:', deleteUserError);
      return NextResponse.json({ error: 'Failed to delete account' }, { status: 500 });
    }

    console.log(`Successfully deleted user ${userId}`);

    return NextResponse.json({
      deleted: true,
      message: 'Account deleted. Your subscription will continue until the end of the billing period.',
      paddle_portal_url: portalUrl,
    });
  } catch (err) {
    console.error('Error in /api/account/delete:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
