import { MessageCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { loadWhatsAppNumber, openWhatsApp } from '../utils/whatsapp';

/**
 * Opens WhatsApp with `text` prefilled — to the number saved in Settings
 * when there is one, otherwise to WhatsApp's contact picker. Nothing is
 * sent by SYNAPSE itself; the user presses send inside WhatsApp.
 *
 * `size` may be a Bootstrap button size ('sm' | 'lg') or an icon pixel size.
 */
export default function WhatsAppShareButton({
  text,
  label = 'WhatsApp',
  className,
  size,
  disabled = false,
}) {
  const { user } = useAuth();

  const iconSize = typeof size === 'number' ? size : 15;
  const sizeClass = typeof size === 'string' && size ? `btn-${size}` : 'btn-sm';
  const buttonClass =
    className || `btn ${sizeClass} btn-ghost-syn d-inline-flex align-items-center gap-2`;

  function handleClick() {
    // Read the saved number at click time so a number just saved in
    // Settings is used without needing a page reload.
    openWhatsApp({ number: loadWhatsAppNumber(user), text });
  }

  const explanation =
    'Opens WhatsApp with this message prefilled. Review it and press send in WhatsApp — SYNAPSE does not send it automatically.';

  return (
    <button
      type="button"
      className={buttonClass}
      onClick={handleClick}
      disabled={disabled}
      title={explanation}
      aria-label={`${label}: ${explanation}`}
    >
      <MessageCircle size={iconSize} aria-hidden="true" />
      {label}
    </button>
  );
}
