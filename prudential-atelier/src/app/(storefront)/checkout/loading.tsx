export default function CheckoutLoading() {
  return (
    <div className="ckc" aria-busy="true" aria-label="Loading checkout">
      <div className="ckc-top" />
      <div className="ckc-room">
        <div className="ckc-side">
          <div className="ckc-skel" style={{ height: 320 }} />
        </div>
        <div className="ckc-main">
          <div className="ckc-skel" style={{ height: 44, width: 220 }} />
          <div className="ckc-skel" style={{ height: 128 }} />
          <div className="ckc-skel" style={{ height: 128 }} />
        </div>
      </div>
    </div>
  );
}
