import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, Platform, Share, StyleSheet, Switch, Text, View } from 'react-native';
import { NEW_HOME } from '@/domain/move';
import { format, money } from '@/domain/money';
import { setClaimMeta } from '@/domain/claimSections';
import { claimsList, markSent } from '@/domain/work';
import { approverLabel, changedSinceSent, claimFingerprint } from '@/domain/approvalRecord';
import { duplicateWarnings } from '@/domain/duplicates';
import { Button, Card, Field, Muted, Screen, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { sendForApproval, withdrawApproval } from '@/services/approvals';
import { approvalNoticeSupport, approvalPushAddress } from '@/services/reminders';
import { update, useAppState } from '@/state/store';

/** Send a claim for approval: makes a private link the approver opens in any browser. No app needed. */
export default function SendApprovalScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const state = useAppState();
  const c = claimsList(state, new Date()).find((x) => x.key === key);
  const [email, setEmail] = useState(c?.meta.approval?.approverEmail ?? '');
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const [tell, setTell] = useState(true);
  const [support] = useState(approvalNoticeSupport);
  const team = state.profile.claimant?.teamCode ? state.profile.claimant.teamName || 'your finance team' : null;
  if (!c) return <Screen><Muted>This claim has nothing on it any more.</Muted></Screen>;
  const who = state.profile.claimant?.fullName || state.profile.name || '';
  const subject = `Expense claim to approve: ${c.name}, ${format(money(c.totalPence))}`;
  const body = (l: string) => `Hello,\n\nPlease could you approve my expense claim for ${c.name} (${format(money(c.totalPence))}). You can see every item and receipt, and approve it or send it back, here:\n\n${l}\n\nNo app or account is needed.\n\nThank you,\n${who}`;

  async function go() {
    if (!c) return;
    // Asked straight from the tap: browsers only show the "Allow notifications?" question then.
    const address = tell && support === 'yes' ? approvalPushAddress() : Promise.resolve(null);
    setBusy(true); setErr('');
    try {
      const old = c.meta.approval;
      if (old) void withdrawApproval(old.id, old.ownerToken).catch(() => undefined);
      const site = Platform.OS === 'web' && typeof location !== 'undefined' ? location.origin : NEW_HOME;
      const push = await address;
      const previous = old?.status === 'approved' && old.decidedAt && changedSinceSent(c) ? { approvedBy: approverLabel(old), approvedAt: old.decidedAt, totalPence: old.sentTotalPence ?? c.totalPence } : null;
      const r = await sendForApproval(c, state.profile, site, {
        notify: push ? { ...push, url: `/claim/${encodeURIComponent(c.key)}` } : null, warnings: duplicateWarnings(c, claimsList(state, new Date())),
        teamCode: state.profile.claimant?.teamCode, approverEmail: email.trim() || undefined, previous,
      });
      update((s) => markSent(setClaimMeta(s, c.key, { approval: { id: r.id, ownerToken: r.ownerToken, approverEmail: email.trim() || undefined, sentAt: new Date().toISOString(), status: 'waiting', fingerprint: claimFingerprint(c), sentTotalPence: c.totalPence } }), c.key, new Date()));
      setLink(r.link);
    } catch {
      setErr('It couldn’t be sent just now. Check you’re online and try again.');
    } finally { setBusy(false); }
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Send for approval' }} />
      {link ? (
        <Card style={{ gap: 10 }}>
          <Title>Ready ✓</Title>
          <Muted>Send this link to {email.trim() || 'whoever approves your claims'}. They open it in a browser, see every item and receipt, and tap Approve or Send back. You’ll see their answer on the claim{tell && support === 'yes' ? ', and get a notification on this phone' : ''}.</Muted>
          <Text selectable style={st.link}>{link}</Text>
          <Button title="📧  Email it to them" onPress={() => Linking.openURL(`mailto:${encodeURIComponent(email.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body(link))}`)} />
          <Button title={copied ? 'Copied ✓' : 'Copy link'} kind="plain" onPress={() => { if (Platform.OS === 'web') void navigator.clipboard?.writeText(link).then(() => setCopied(true)); else void Share.share({ message: link }); }} />
          {Platform.OS !== 'web' ? <Button title="Share…" kind="plain" onPress={() => Share.share({ message: body(link) })} /> : null}
          <Button title="Back to the claim" kind="plain" onPress={() => router.back()} />
        </Card>
      ) : (
        <>
          <Card style={{ gap: 6 }}>
            <Title>{c.name} · {format(money(c.totalPence))}</Title>
            <Muted>Your approver gets a private link to this claim: your work items, the receipt photos, the totals and budget codes. Your personal items are only counted, and your bank details, address and date of birth are never sent.</Muted>
            {team ? (
              <Muted>It also goes to {team}’s finance view, where it’s kept for 6 years (what HMRC asks for) so finance can check and pay it. It’s kept on the app’s server, in the EU.</Muted>
            ) : (
              <Muted>It’s kept on the app’s server (in the EU) and deleted 30 days after they answer, or after 45 days if they don’t.</Muted>
            )}
          </Card>
          <Field label="Approver’s email (optional)" placeholder="e.g. manager@imperial.ac.uk" keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} />
          {support !== 'no' ? (
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={st.t}>🔔 Tell me when they answer</Text>
                <Muted>{support === 'homeScreen' ? 'Add this website to your Home Screen first (Share, then Add to Home Screen), then open it from there.' : 'A notification on this phone when they approve or send it back.'}</Muted>
              </View>
              {support === 'yes' ? <Switch value={tell} onValueChange={setTell} accessibilityLabel="Tell me when they answer" /> : null}
            </Card>
          ) : null}
          {err ? <Text style={{ color: colours.danger, fontWeight: '600' }}>{err}</Text> : null}
          <Button title={busy ? 'Sending… (photos can take a moment)' : c.meta.approval ? 'Send a new link' : 'Make the approval link'} disabled={busy} onPress={go} />
        </>
      )}
    </Screen>
  );
}

const st = StyleSheet.create({ t: { fontSize: 15, fontWeight: '600', color: colours.text }, link: { fontSize: 13, color: colours.accent, padding: 10, backgroundColor: '#F1F5F3', borderRadius: 8 } });
