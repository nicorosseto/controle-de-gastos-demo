import { accountIcons, suggestAccountIcon } from "../account-icons.js";

export default function AccountIcon({ item, choice }) {
  const icon = Object.hasOwn(accountIcons, choice) ? choice : suggestAccountIcon(item);
  return <img className="account-icon" src={`${import.meta.env.BASE_URL}conta-icones/${icon}.png`} alt={accountIcons[icon]} width="36" height="36" />;
}
