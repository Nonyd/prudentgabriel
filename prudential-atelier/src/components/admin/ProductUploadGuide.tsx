import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PrintGuideButton } from "./PrintGuideButton";

function Must() {
  return (
    <span className="calm-chip ml-2 !min-h-[22px] align-middle !text-11px" data-tone="wine">
      Must fill
    </span>
  );
}

function Skip() {
  return (
    <span className="calm-tag ml-2 align-middle">
      Skip if unsure
    </span>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="card-surface calm-catalogue-kpi rounded-2xl p-6 print:break-inside-avoid">
      <h2 className="flex items-center gap-3 font-display text-[24px] font-semibold text-ink">
        <span className="calm-catalogue-step-no flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sand/40 font-sans text-sm font-medium text-ink">
          {n}
        </span>
        {title}
      </h2>
      <div className="mt-4 space-y-3 font-sans text-15px leading-relaxed text-ink">{children}</div>
    </section>
  );
}

export function ProductUploadGuide() {
  return (
    <article className="mx-auto max-w-3xl space-y-6 pb-16 font-sans">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link
            href="/admin/products"
            className="mb-2 inline-flex items-center gap-1.5 font-sans text-13px text-text-mid hover:text-ink print:hidden"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            Products
          </Link>
          <h1 className="font-display text-ink">How to upload a product</h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-text-mid">
            Follow this page from top to bottom. You do not need to be technical. If a box says
            “Skip if unsure”, leave it empty.
          </p>
        </div>
        <PrintGuideButton />
      </header>

      <div className="calm-now card-surface rounded-2xl p-5 print:break-inside-avoid">
        <p className="font-display text-[22px] font-semibold text-ink">Three rules</p>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-15px leading-relaxed text-ink">
          <li>
            Do <strong>not</strong> click <strong>Publish</strong> until photos, naira price, and sizes
            are filled in.
          </li>
          <li>
            Click <strong>Save draft</strong> often. If you close the tab without saving, the product is lost.
          </li>
          <li>
            After you publish, open the shop and look at the product the way a customer would.
          </li>
        </ol>
      </div>

      <section className="card-surface rounded-2xl p-6 print:break-inside-avoid">
        <h2 className="font-display text-[24px] font-semibold text-ink">Before you sit down</h2>
        <p className="mt-3 text-15px leading-relaxed text-ink">
          Get these ready on your computer or phone:
        </p>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-15px leading-relaxed text-ink">
          <li>The product name (exactly as it should appear, for example “The Avril Gown”).</li>
          <li>
            At least <strong>2 photos</strong>, ideally 4–6. First photo = front. Second photo = the look that
            should appear when someone hovers on the shop.
          </li>
          <li>The naira price for each size (or one price if every size costs the same).</li>
          <li>The sizes you offer (every piece is made to order).</li>
          <li>
            A short sentence about the piece, plus fabric and care notes if you have them.
          </li>
        </ul>
        <div className="mt-4 rounded-xl bg-warning-soft px-4 py-3 text-14px leading-relaxed text-warning">
          <strong>iPhone photos:</strong> the website does <em>not</em> accept HEIC files. Save or export as
          JPG or PNG first. On iPhone: Settings → Camera → Formats → Most Compatible. Or AirDrop / share
          the photo and choose JPG.
        </div>
        <p className="mt-3 text-14px text-text-mid">
          Allowed photo types: JPG, JPEG, PNG, or WebP. Each photo must be under 5 MB. Do not upload PDF,
          Word, GIF, or video here.
        </p>
      </section>

      <section className="card-surface rounded-2xl p-6 print:break-inside-avoid">
        <h2 className="font-display text-[24px] font-semibold text-ink">Two ways to add a product</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-gold/40 bg-gold/5 p-4">
            <p className="text-11px font-semibold uppercase tracking-[0.14em] text-nut">Easier — use this if you can</p>
            <p className="mt-2 font-display text-lg text-ink">Copy a similar product</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-14px leading-relaxed text-ink">
              <li>Open Products and find a piece that is almost the same.</li>
              <li>Click the name to open it.</li>
              <li>Click <strong>Duplicate</strong> at the top.</li>
              <li>Change the name, photos, and price.</li>
              <li>Save draft, check, then Publish.</li>
            </ol>
            <p className="mt-2 text-13px text-text-mid">
              Duplicate makes an unpublished copy. Customers cannot see it until you publish.
            </p>
          </div>
          <div className="rounded-2xl border border-sand p-4">
            <p className="text-11px font-semibold uppercase tracking-[0.14em] text-text-light">From scratch</p>
            <p className="mt-2 font-display text-lg text-ink">Start with a blank form</p>
            <p className="mt-2 text-14px leading-relaxed text-ink">
              Use this when there is no similar product to copy. The form has four stages: the piece,
            sizes and prices, delivery and custom, then publishing.
            </p>
          </div>
        </div>
      </section>

      <Step n={1} title="Log in and open Products">
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            Go to the staff login:{" "}
            <a href="https://prudentgabriel.com/login?tab=staff" className="text-nut underline">
              prudentgabriel.com/login
            </a>{" "}
            (choose Staff).
          </li>
          <li>Type the email and password your manager gave you. Click Sign in.</li>
          <li>
            In the left menu, open <strong>Shop</strong>, then click <strong>Products</strong>.
          </li>
          <li>
            Click the wine-coloured <strong>+ Add product</strong> button at the top right.
          </li>
        </ol>
        <p className="text-14px text-text-mid">
          Only use staging.prudentgabriel.com if your manager told you to practise there. The live shop
          is prudentgabriel.com.
        </p>
      </Step>

      <Step n={2} title="Name and description">
        <p>
          <strong>Product name</strong>
          <Must />
          <br />
          Type the name customers should see. Example: <em>The Avril Gown</em>.
          Click outside the box when you are done. The <strong>Web address</strong> fills itself. Leave it
          alone.
        </p>
        <p>
          <strong>Short description</strong>
          <Skip />
          <br />
          One or two sentences. Maximum 200 characters. This is a quick summary, not the full story.
        </p>
        <p>
          <strong>Full description</strong>
          <Must />
          <br />
          Write the product story here. Include fabric, lining, and care instructions in this same box
          (for example: “Dry clean only. Lined. Concealed back zip.”). This text appears on the product
          page under “Product Details”.
        </p>
      </Step>

      <Step n={3} title="Upload photos">
        <p>
          Click the dashed box that says <strong>Drop images here or click to upload</strong>. Select
          your photos. You can select several at once. Wait until it says “Images uploaded”.
        </p>
        <p>Order matters. Upload in this order (or set Primary after):</p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            <strong>Photo 1 — Primary (★)</strong> — the main front shot. This is what shoppers see first
            on the shop and in search.
          </li>
          <li>
            <strong>Photo 2</strong> — a second angle. When someone moves their mouse over the product on
            the shop, this photo appears.
          </li>
          <li>
            <strong>Photos 3–6</strong> — back, fabric close-up, styling. Nice to have, not required.
          </li>
        </ol>
        <p>
          To make a photo the main one, click <strong>☆ Set primary</strong> under it. The gold ★ means
          that photo is the main one.
        </p>
        <p>
          To delete a photo, click <strong>Remove</strong>. If you remove the primary photo, the next one
          becomes primary automatically.
        </p>
        <p className="text-14px text-text-mid">
          You need at least two photos for the hover change to work on the shop. One photo is allowed, but
          nothing will swap on hover.
        </p>
      </Step>

      <Step n={4} title="Price and sizes">
        <p>
          This is the part that makes the product buyable. Please go slowly.
        </p>
        <p>
          <strong>Starting ₦ for new sizes</strong>
          <Must />
          <br />
          Type the naira price, for example <em>185000</em> (no commas, no ₦ sign). The form starts at
          1000 — that is only a placeholder. Change it.
        </p>
        <p>
          <strong>Base $ and Base £</strong>
          <Skip />
          <br />
          Leave these empty. The website will convert from naira. Only fill them if your manager gave you
          a fixed dollar or pound selling price.
        </p>
        <p>
          <strong>Default kg / L / W / H</strong>
          <Skip />
          <br />
          Parcel weight and size for shipping. Leave blank unless you have measured the packed garment.
        </p>
        <p>
          <strong>Sizes</strong>
          <Must />
        </p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            Tick the sizes you sell (XS, S, M, L, XL, XXL). Un-tick sizes you do not have.
          </li>
          <li>
            Click <strong>Add these sizes</strong>. This creates one row per size (6 through 22).
          </li>
          <li>
            If every size is the same price, use <strong>Copy this price onto every size</strong> — you
            will be asked to confirm, because it replaces prices you already typed.
          </li>
          <li>
            Every size is made to order. Customers can buy any size you list. There is no stock count.
          </li>
        </ol>
        <p>
          The SKU fills itself when you save (it looks like PA-AVRIL-10). You do not need to type
          one. Open <strong>Advanced</strong> only if a warehouse already has a different code.
        </p>
        <p>
          Need a size that is not in the list (for example One Size)? Click{" "}
          <strong>+ Add size</strong> and type the size name in the Size box.
        </p>
        <div className="rounded-xl bg-warning-soft px-4 py-3 text-14px leading-relaxed text-warning">
          You must keep at least one size row. Do not delete the last row.
        </div>
      </Step>

      <Step n={5} title="Sale prices (only if it is on sale)">
        <p>Skip this whole step if the product is not on sale.</p>
        <ol className="list-decimal space-y-2 pl-5">
          <li>Tick <strong>On sale</strong>.</li>
          <li>
            On each size row, type the sale naira price in the <strong>Sale price</strong> column. This must
            be lower than the regular price.
          </li>
        </ol>
        <p>
          If you fill Sale ₦ but forget to tick “Product is on sale”, shoppers still pay the regular
          price. Both are required.
        </p>
      </Step>

      <Step n={6} title="Colours, Complete the Look, and SEO">
        <p>
          <strong>Colours</strong>
          <Skip />
          <br />
          Only if the same product comes in more than one colour. Click <strong>+ Add colour</strong>,
          type the colour name (Ivory, Black), and pick the colour square. Leave Image URL empty unless
          your manager gave you a link.
        </p>
        <p>
          <strong>Complete the Look</strong>
          <Skip />
          <br />
          Optional. Search for up to 4 other published products shoppers might add with this piece
          (shoes, a wrap, jewellery).
        </p>
        <p>
          <strong>SEO (Meta title and Meta description)</strong>
          <Skip />
          <br />
          Leave empty. Google will use the product name and description.
        </p>
      </Step>

      <Step n={7} title="The right-hand boxes (Status and Organisation)">
        <p>
          <strong>Category</strong>
          <Must />
          <br />
          Choose the closest match: Bridal, Evening Wear, Casual, Formal, Kiddies, or Accessories.
        </p>
        <p>
          <strong>Product type</strong>
          <Must />
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>RTW</strong> — ready to wear, made to order. Most shop products are
            this.
          </li>
          <li>
            <strong>Bespoke</strong> — made to order / by commission. Only choose this if that is truly
            the case.
          </li>
        </ul>
        <p>
          <strong>Tags</strong>
          <Skip />
          <br />
          Optional labels, separated by commas. Example: <em>bridal, autumn-2026</em>. If a collection
          uses an auto-tag, putting that same tag here will add the product to that collection
          automatically after you publish.
        </p>
        <p className="font-medium">The ticks on the right:</p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Published</strong> — leave this off while you work. Use the Publish button at the top
            when everything is ready.
          </li>
          <li>
            <strong>Featured</strong> — only tick if your manager asked for this piece to be highlighted.
          </li>
          <li>
            <strong>New arrival</strong> — tick for new pieces. Shoppers see a “New” badge. Untick later
            when it is no longer new.
          </li>
          <li>
            <strong>Bespoke available</strong> — tick if customers can also commission a made-to-measure
            version of this RTW piece. On ready-to-wear pages that offer is not shown next to the size picker;
            they book through Atelier.
          </li>
          <li>
            <strong>Offer custom</strong> — she can enter measurements so the piece is cut to her body.
          </li>
        </ul>
      </Step>

      <Step n={8} title="Save draft, check, then Publish">
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            Click <strong>Save draft</strong> at the top. You should see “Product created” or “Changes
            saved”. The page will reopen in Edit mode.
          </li>
          <li>Scroll through once more. Check name, photos, and each size’s price.</li>
          <li>
            When it is ready for customers, click the wine <strong>Publish</strong> button.
          </li>
          <li>
            Open a new browser tab and go to the shop. Search for the product name, or open{" "}
            <code className="rounded-sm bg-bg-page px-1 text-13px">prudentgabriel.com/shop/</code>{" "}
            plus the slug shown under the name box.
          </li>
        </ol>
        <p>
          If something looks wrong, come back to the product, fix it, and click <strong>Save draft</strong>{" "}
          (if you want it hidden) or <strong>Publish</strong> again (to keep it live with the fixes).
        </p>
        <p>
          To hide a live product without deleting it: open it, untick Published, then click Save draft.
          Or on the Products list, switch the Published toggle off.
        </p>
      </Step>

      <section className="card-surface rounded-2xl p-6 print:break-inside-avoid">
        <h2 className="font-display text-[24px] font-semibold text-ink">Put it in a collection</h2>
        <p className="mt-3 text-15px leading-relaxed text-ink">
          Publishing does not automatically put the product in a collection page (for example a named
          launch). Do this after the product exists:
        </p>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-15px leading-relaxed text-ink">
          <li>
            Left menu: <strong>Shop</strong> → <strong>Collections</strong>.
          </li>
          <li>Click the collection name.</li>
          <li>Click <strong>Edit collection</strong>.</li>
          <li>
            Under <strong>Also include these products</strong>, type the product name, then click it in
            the list.
          </li>
          <li>Save the collection.</li>
        </ol>
        <p className="mt-3 text-14px text-text-mid">
          If the collection has an auto-tag, you can instead put that same tag on the product (step 7)
          and skip the manual search — but the product must be published for auto-tag to pick it up.
        </p>
      </section>

      <section className="card-surface rounded-2xl p-6 print:break-inside-avoid">
        <h2 className="font-display text-[24px] font-semibold text-ink">Change an existing product</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-15px leading-relaxed text-ink">
          <li>Go to Products.</li>
          <li>Use the search box to find the name.</li>
          <li>Click the product name.</li>
          <li>Change what you need. Click Save draft or Publish when finished.</li>
        </ol>
        <p className="mt-3 text-15px leading-relaxed text-ink">
          On the Products list you can also:
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-15px leading-relaxed text-ink">
          <li>Turn Published on or off with the switch.</li>
          <li>Turn Featured or New on or off with the switches.</li>
          <li>
            Change the naira price inline only if the product has <em>one</em> size. If it has several
            sizes, click the name and edit each size row.
          </li>
        </ul>
        <p className="mt-3 text-14px text-text-mid">
          Do not click Delete unless you are sure. Deleted products cannot be brought back. Hide with
          Unpublish instead.
        </p>
      </section>

      <section className="card-surface rounded-2xl p-6 print:break-inside-avoid">
        <h2 className="font-display text-[24px] font-semibold text-ink">If something goes wrong</h2>
        <dl className="mt-4 space-y-4 text-15px leading-relaxed text-ink">
          <div>
            <dt className="font-medium">The page says the name or web address is too short / invalid</dt>
            <dd className="mt-1 text-text-mid">
              Name needs at least 2 characters. The web address should be lowercase letters, numbers, and hyphens
              only — click outside the name box and let it fill itself.
            </dd>
          </div>
          <div>
            <dt className="font-medium">Upload failed / file is too large / only JPEG PNG or WebP</dt>
            <dd className="mt-1 text-text-mid">
              Convert HEIC or GIF to JPG. Make sure the file is under 5 MB. Try one photo at a time.
            </dd>
          </div>
          <div>
            <dt className="font-medium">I cannot click Publish / I see a red note about variants</dt>
            <dd className="mt-1 text-text-mid">
              Every size row needs a size name and a price of at least 1.
              The naira price cannot be 0.
            </dd>
          </div>
          <div>
            <dt className="font-medium">The product is not on the shop</dt>
            <dd className="mt-1 text-text-mid">
              It is still a draft. Click Publish. Also check you are looking at prudentgabriel.com, not
              staging.
            </dd>
          </div>
          <div>
            <dt className="font-medium">Hover does not change the photo</dt>
            <dd className="mt-1 text-text-mid">
              Upload a second photo. The second photo is the hover image.
            </dd>
          </div>
          <div>
            <dt className="font-medium">A photo shows “Hosted on old server”</dt>
            <dd className="mt-1 text-text-mid">
              Open the product (Edit) and click “Re-upload to Cloudinary”. Wait until it finishes.
            </dd>
          </div>
          <div>
            <dt className="font-medium">Sale price is filled but customers still see the old price</dt>
            <dd className="mt-1 text-text-mid">
              Tick “Product is on sale”, then Publish / save again.
            </dd>
          </div>
        </dl>
      </section>

      <section className="calm-now card-surface rounded-2xl p-6 print:break-inside-avoid">
        <h2 className="font-display text-[24px] font-semibold text-ink">Printable checklist</h2>
        <p className="mt-2 text-14px text-text-mid">Tick these before you click Publish.</p>
        <ul className="mt-4 space-y-2 text-15px text-ink">
          {[
            "Name is spelled correctly",
            "Web address was left alone (filled itself)",
            "Full description includes fabric and care",
            "At least 2 photos uploaded",
            "The front shot is marked ★ Primary",
            "Price in naira is the real price, not 0",
            "Every size you sell has a row",
            "Every size you sell has a price",
            "Category and Ready to wear / Bespoke are correct",
            "If on sale: tick is on AND sale price is filled",
            "I clicked Save draft first and checked the page",
            "After Publish, I opened the shop and looked at it",
            "If it belongs in a collection, I added it there",
          ].map((item) => (
            <li key={item} className="flex gap-3">
              <span className="mt-0.5 inline-block h-4 w-4 shrink-0 rounded-md border border-sand bg-bg-card" />
              {item}
            </li>
          ))}
        </ul>
      </section>

      <p className="text-center text-sm text-text-light print:hidden">
        Stuck? Ask your manager before deleting anything.{" "}
        <Link
          href="/admin/products/new"
          className="ml-1 inline-flex min-h-[40px] items-center rounded-full bg-choc px-5 text-sm font-medium text-cream hover:opacity-90"
        >
          Add a product now
        </Link>
      </p>
    </article>
  );
}
