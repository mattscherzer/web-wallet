import { useLocation } from 'react-router';

export default function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}
