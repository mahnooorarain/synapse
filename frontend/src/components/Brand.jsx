import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';

export default function Brand({ to = '/' }) {
  return (
    <Link to={to} className="brand-syn d-inline-flex align-items-center gap-2">
      <span className="icon-chip" style={{ width: 36, height: 36, borderRadius: 10 }}>
        <Sparkles size={19} />
      </span>
      SYNAPSE<span className="brand-dot">.</span>
    </Link>
  );
}
