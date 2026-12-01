import { Card } from '../../components/ui';
import { useMe } from '../../lib/auth';

export function AccountSection() {
  const { data: me } = useMe();
  return (
    <Card title="Account">
      <p className="small">{me?.email}</p>
    </Card>
  );
}
