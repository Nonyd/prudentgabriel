import { CheckoutClient } from "@/components/checkout/CheckoutClient";
import { CheckoutTop } from "@/components/checkout/CheckoutTop";

export default function CheckoutPage() {
  return (
    <div className="ckc">
      <CheckoutTop />
      <CheckoutClient />
    </div>
  );
}
