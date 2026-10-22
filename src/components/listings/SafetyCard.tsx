import { Icon } from "@/components/ui/Icon";

export function SafetyCard() {
  return (
    <aside className="safety" aria-label="Borrow safely">
      <div className="safety-head">
        <Icon name="shield" size={16} /> Borrow safely
      </div>
      <ul>
        <li>Meet in a public place, like a café or your society gate.</li>
        <li>Check the item together and take photos before handover.</li>
        <li>Keep chats inside BorrowHere. Never share an OTP.</li>
      </ul>
    </aside>
  );
}
