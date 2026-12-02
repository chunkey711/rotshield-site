import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase-admin';

// POST /api/lead/
// Creates a new lead when user submits email on quiz
// Each email submission creates a new lead (no deduplication)
export async function POST(request) {
  try {
    const body = await request.json();
    const { email, answers, fbc, fbp, utm } = body;

    // Validate email
    if (!email || typeof email !== 'string') {
      return NextResponse.json(
        { error: 'Email is required' },
        { status: 400 }
      );
    }

    // Basic email format validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return NextResponse.json(
        { error: 'Invalid email format' },
        { status: 400 }
      );
    }

    // Validate body size (prevent abuse)
    const bodyString = JSON.stringify(body);
    if (bodyString.length > 50000) {
      return NextResponse.json(
        { error: 'Request body too large' },
        { status: 413 }
      );
    }

    const supabase = createAdminClient();

    const { data, error } = await supabase
      .from('leads')
      .insert({
        email: email.toLowerCase().trim(),
        answers: answers || {},
        fbc: fbc || null,
        fbp: fbp || null,
        utm: utm || {},
      })
      .select('id')
      .single();

    if (error) {
      console.error('Failed to create lead:', error);
      return NextResponse.json(
        { error: 'Failed to create lead' },
        { status: 500 }
      );
    }

    return NextResponse.json({ id: data.id });
  } catch (err) {
    console.error('Error in /api/lead:', err);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
