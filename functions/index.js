const admin = require('firebase-admin');
const { defineSecret, defineString } = require('firebase-functions/params');
const { HttpsError, onCall } = require('firebase-functions/v2/https');

admin.initializeApp();

const resendApiKey = defineSecret('RESEND_API_KEY');
const adminInviteFrom = defineString('ADMIN_INVITE_FROM');
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const firestore = admin.firestore();

exports.manageAdmins = onCall({
  region: 'us-central1',
  secrets: [resendApiKey],
}, async (request) => {
  const requesterUid = request.auth && request.auth.uid;
  if (!requesterUid) throw new HttpsError('unauthenticated', 'Sign in before managing admin access.');

  const requester = await firestore.doc(`admins/${requesterUid}`).get();
  if (!requester.exists) throw new HttpsError('permission-denied', 'Only current admins can manage admin access.');

  const action = request.data && request.data.action;
  const auth = admin.auth();

  if (action === 'list') {
    const snapshot = await firestore.collection('admins').get();
    const administrators = await Promise.all(snapshot.docs.map(async (document) => {
      const savedEmail = document.data().email;
      if (typeof savedEmail === 'string' && savedEmail) {
        return { uid: document.id, email: savedEmail };
      }

      try {
        const user = await auth.getUser(document.id);
        return { uid: document.id, email: user.email || '(email unavailable)' };
      } catch (error) {
        if (error.code === 'auth/user-not-found') {
          return { uid: document.id, email: '(account not found)' };
        }
        throw error;
      }
    }));
    return { administrators };
  }

  if (action === 'approveInvite') {
    const email = typeof request.data.email === 'string' ? request.data.email.trim() : '';
    if (!emailPattern.test(email)) throw new HttpsError('invalid-argument', 'Enter a valid email address.');

    let user;
    let createdAccount = false;
    try {
      user = await auth.getUserByEmail(email);
    } catch (error) {
      if (error.code !== 'auth/user-not-found') throw error;
      try {
        user = await auth.createUser({ email });
        createdAccount = true;
      } catch (createError) {
        if (createError.code !== 'auth/email-already-exists') throw createError;
        user = await auth.getUserByEmail(email);
      }
    }
    if (user.disabled) {
      throw new HttpsError('failed-precondition', 'This Firebase account is disabled. Re-enable it before approving admin access.');
    }

    const target = firestore.doc(`admins/${user.uid}`);
    const existing = await target.get();
    if (existing.exists) return { status: 'already-admin' };

    let setupLink;
    try {
      setupLink = await auth.generatePasswordResetLink(user.email);
    } catch (error) {
      console.error('Could not generate the admin password setup link.', error);
      throw new HttpsError('failed-precondition', 'The account is ready, but Firebase could not generate a password setup link. Check Authentication settings, then approve this address again.');
    }
    let response;
    try {
      response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey.value()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: adminInviteFrom.value(),
          to: [user.email],
          subject: 'Set up your DelicateStones admin account',
          text: [
            'An existing DelicateStones admin approved your admin account.',
            '',
            'Set your password using this secure Firebase link:',
            setupLink,
            '',
            'After setting your password, sign in at https://delicatestones.vercel.app/admin.html',
            'If you were not expecting this invitation, you can ignore this email.',
          ].join('\n'),
        }),
      });
    } catch (error) {
      console.error('Could not send admin setup email through Resend.', error);
      throw new HttpsError('unavailable', 'The account is ready, but the setup email could not be sent. Fix the email service configuration, then approve this address again to resend the link.');
    }

    if (!response.ok) {
      console.error(`Resend rejected an admin setup email (${response.status}).`);
      throw new HttpsError('failed-precondition', 'The account is ready, but the setup email could not be sent. Check the Resend sender and API key, then approve this address again to resend the link.');
    }

    await target.set({
      email: user.email,
      grantedBy: requesterUid,
      grantedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    return { status: 'approved', createdAccount };
  }

  if (action === 'revoke') {
    const targetUid = typeof request.data.uid === 'string' ? request.data.uid : '';
    if (!targetUid) throw new HttpsError('invalid-argument', 'Choose an admin account to remove.');
    if (targetUid === requesterUid) {
      throw new HttpsError('failed-precondition', 'You cannot remove your own admin access here.');
    }

    const target = firestore.doc(`admins/${targetUid}`);
    const [existing, administrators] = await Promise.all([
      target.get(),
      firestore.collection('admins').get(),
    ]);
    if (!existing.exists) throw new HttpsError('not-found', 'That account is not an admin.');
    if (administrators.size <= 1) {
      throw new HttpsError('failed-precondition', 'At least one admin account must remain.');
    }

    await target.delete();
    return { status: 'revoked' };
  }

  throw new HttpsError('invalid-argument', 'Choose list, approveInvite, or revoke.');
});
