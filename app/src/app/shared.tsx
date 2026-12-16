import { Text, View } from 'react-native';
import { Card, Label, Muted, Screen, Title } from '@/components/ui';
import { colours } from '@/components/theme';
import { SHARING_TITLE } from '@/components/SharingSwitch';

const SHARED = [
  ['Monthly totals by category', 'e.g. Groceries £150, rounded to the nearest £5'],
  ['Your city and student type', 'e.g. London, international student'],
  ['Prices of things on your receipts', 'The product, the price for one, the shop chain (e.g. Tesco), your city and the week. Never the day or the branch.'],
] as const;
const NEVER = ['Your name, email or phone', 'Exact amounts, dates or times', 'Your card or bank details', 'Where you are', 'Anything marked as work', 'Your photos (we read them, then they’re gone)'];

export default function WhatsShared() {
  return (
    <Screen>
      <Title>{SHARING_TITLE}</Title>
      <Muted>
        When this is on, the app adds a few anonymous numbers to everyone else’s. In return you see what students in your city usually spend, and where things are cheaper.
      </Muted>
      <Label>What’s shared</Label>
      <Card style={{ gap: 10 }}>
        {SHARED.map(([what, detail]) => (
          <View key={what}><Title>✓ {what}</Title><Muted>{detail}</Muted></View>
        ))}
      </Card>
      <Label>Never shared</Label>
      <Card style={{ gap: 6 }}>
        {NEVER.map((n) => <Text key={n} style={{ fontSize: 15, color: colours.text }}>✕ {n}</Text>)}
      </Card>
      <Label>How we keep it anonymous</Label>
      <Card style={{ gap: 6 }}>
        <Muted>Your phone sends a random code instead of who you are, and the code changes every month.</Muted>
        <Muted>Averages only appear once 20 students in a city have shared that month. A shop’s price only appears once 3 different people reported it in the last 30 days.</Muted>
        <Muted>You can turn this off any time on the Limit tab. Your own spending stays on your phone either way.</Muted>
        <Muted>If you turn on the 10pm reminder on the website, your browser’s notification address is kept so the reminder can reach you. Nothing else is attached to it, and turning the reminder off deletes it. In the phone app the reminder is set on your phone and nothing is sent.</Muted>
      </Card>
    </Screen>
  );
}
