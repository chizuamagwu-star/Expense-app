import { Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { handledTotals } from '@/domain/approvalLog';
import { format, money } from '@/domain/money';
import { Button, Card, Muted, Screen, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { downloadLogExcel, logExcel } from '@/services/approvalLogFiles';
import { useAppState } from '@/state/store';

const gbp = (p: number) => format(money(p));
const when = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Every claim this phone's owner approved or sent back, kept here for their own record. */
export default function ApprovalsHandled() {
  const list = useAppState().approvalsHandled ?? [];
  const t = handledTotals(list);
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Approvals I’ve handled' }} />
      {!list.length ? (
        <Card><Muted>When you approve or send back a claim from a link, a copy of your answer is kept here.</Muted></Card>
      ) : (
        <>
          <Card style={{ gap: 4 }}>
            <Title>{t.approved} approved · {gbp(t.approvedPence)}</Title>
            {t.sentBack ? <Muted>{t.sentBack} sent back</Muted> : null}
            <Muted>Kept on this phone only. The claims themselves are deleted from the server 30 days after you answer.</Muted>
          </Card>
          {logExcel ? <Button title="Download as Excel" kind="plain" onPress={() => void downloadLogExcel(list)} /> : null}
          <Card style={{ gap: 0, paddingVertical: 2 }}>
            {list.map((h, i) => (
              <View key={h.id} style={[st.row, i > 0 && st.line]}>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={st.name}>{h.claimant || 'Someone'}: {h.purpose}</Text>
                    <Muted>{h.items} {h.items === 1 ? 'item' : 'items'}{h.payer ? ` · to ${h.payer}` : ''}{h.costCentre ? ` · ${h.costCentre}` : ''}</Muted>
                    <Text style={[st.answer, { color: h.decision === 'approved' ? colours.accent : colours.danger }]}>
                      {h.decision === 'approved' ? '✓ Approved' : 'Sent back'} {when(h.at)}{h.approverName ? ` as ${h.approverName}` : ''}
                    </Text>
                    {h.note ? <Muted>“{h.note}”</Muted> : null}
                  </View>
                  <Text style={st.name}>{gbp(h.totalPence)}</Text>
                </View>
              </View>
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}

const st = StyleSheet.create({
  row: { paddingVertical: 12 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colours.line },
  name: { fontSize: 15, fontWeight: '600', color: colours.text },
  answer: { fontSize: 13, fontWeight: '600' },
});
