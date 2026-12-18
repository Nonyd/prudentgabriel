import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { groupClientsByPlace, loadClientPlaceRows, NOT_RECORDED } from "@/lib/client-places";

export const dynamic = "force-dynamic";

/**
 * Slice BC4 — where her brides are. Counts by country, state and city from the
 * addresses already held. No names, no map. Gated like its API: `clients` or
 * `reports` (see admin-route-access).
 */
export default async function ClientPlacesPage() {
  const places = groupClientsByPlace(await loadClientPlaceRows());
  const located = places.countries.filter((c) => c.name !== NOT_RECORDED);
  const cityCount = located.reduce(
    (n, c) => n + c.states.reduce((m, s) => m + s.cities.filter((city) => city.name !== NOT_RECORDED).length, 0),
    0,
  );
  const abroad = located.filter((c) => c.name !== "Nigeria").reduce((n, c) => n + c.clients, 0);

  const figures = [
    { label: "Clients", value: places.total },
    { label: "Countries", value: located.length },
    { label: "Cities", value: cityCount },
    { label: "Clients abroad", value: abroad },
  ];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link href="/admin/clients" className="inline-flex items-center gap-1 font-sans text-sm text-text-mid hover:text-nut">
        <ChevronLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden />
        Clients
      </Link>

      <header>
        <h1 className="font-display text-ink">Where clients are</h1>
        <p className="mt-1 font-sans text-base text-text-mid">Where our clients live and celebrate.</p>
        <p className="mt-2 max-w-3xl font-sans text-sm text-text-light">
          Counted by the address on file (her default, else her latest), else where she said she lives on her enquiry,
          else the country she gave at booking. {places.notRecorded} with no place recorded.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {figures.map((f) => (
          <div key={f.label} className="card-surface px-4 py-3.5 sm:px-5 sm:py-4">
            <p className="font-sans text-sm text-text-mid">{f.label}</p>
            <p className="mt-0.5 font-display text-[1.9rem] font-semibold leading-tight text-ink">
              {f.value.toLocaleString("en-NG")}
            </p>
          </div>
        ))}
      </div>

      {places.countries.length === 0 ? (
        <p className="card-surface p-6 font-sans text-sm text-text-mid">No clients yet.</p>
      ) : null}

      {places.countries.map((country) => (
        <section key={country.name} aria-labelledby={`place-${country.name}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
            <h2 id={`place-${country.name}`} className="font-display text-[1.6rem] font-semibold leading-tight text-ink">
              {country.name}
            </h2>
            <p className="font-sans text-sm text-text-mid">
              {country.clients} client{country.clients === 1 ? "" : "s"} · {country.withCommission} with a commission
            </p>
          </div>
          {country.name === NOT_RECORDED ? (
            <p className="mt-2 px-1 font-sans text-sm text-text-light">
              No address, enquiry or booking country on file for these clients.
            </p>
          ) : (
            <div className="card-surface mt-1 overflow-x-auto">
              <table className="pill-rows w-full min-w-[34rem] font-sans text-sm">
                <thead>
                  <tr className="text-left font-sans text-11px font-semibold uppercase tracking-[0.14em] text-text-light">
                    <th className="px-5 pb-1 font-semibold">State</th>
                    <th className="px-3 pb-1 font-semibold">Cities</th>
                    <th className="px-3 pb-1 text-right font-semibold">Clients</th>
                    <th className="px-5 pb-1 text-right font-semibold">With a commission</th>
                  </tr>
                </thead>
                <tbody>
                  {country.states.map((state) => (
                    <tr key={state.name}>
                      <td className="px-5 py-3 text-base text-ink">{state.name}</td>
                      <td className="px-3 py-3">
                        <span className="flex flex-wrap gap-1.5">
                          {state.cities.map((c) => (
                            <span key={c.name} className="calm-tag !text-xs !font-medium !normal-case !tracking-normal">
                              {c.name} · {c.clients}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right text-base text-ink">{state.clients}</td>
                      <td className="px-5 py-3 text-right text-text-mid">{state.withCommission}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
