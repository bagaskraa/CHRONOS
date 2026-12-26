"use client";

import { useState } from "react";
import { business, label, money, time } from "../_ui/format";
import { Heading, Icon } from "../_ui/parts";
import { useDesk } from "../_ui/workspace";
import { CoffeeShop } from "../../_landing/graphics";

export function Shop() {
  const { twin, shop, task, refresh, busy } = useDesk();
  const [query, setQuery] = useState("");
  const visible = shop.products.filter(p => p.name.toLowerCase().includes(query.trim().toLowerCase()));
  const latest = shop.versions.at(-1);
  return <>
    <Heading title="Etalase demo" aside={<button className="secondary" disabled={busy} onClick={() => void task(() => refresh())}><Icon name="undo" />Perbarui katalog</button>}>
      <span>Katalog versi {shop.version}</span><span>{latest ? time(latest.at) : "Katalog awal"}</span>
    </Heading>
    <section className="menu-sheet panel">
      <div className="awning" aria-hidden="true" />
      <header>
        <CoffeeShop size={77} />
        <h2>{business(twin.scenario)}</h2>
        <p>{twin.scenario.businessType}{twin.scenario.location ? " · " + twin.scenario.location : ""}</p>
      </header>
      {shop.active.length > 0 && <div className="stack specials">
        {shop.active.map(change => {
          const offer = shop.offers[change];
          return <div className="between" key={change}>
            <div>
              <h3>{offer?.name ?? label(change)}</h3>
              {offer && <p>{offer.products.join(" + ")} · {offer.hours ? offer.hours.start + ".00 – " + offer.hours.end + ".00" : "Sepanjang hari"}</p>}
              {!offer && <small>Aktif di katalog demo</small>}
            </div>
            {offer && <div className="row"><s>{money(offer.normalPrice)}</s><b>{money(offer.price)}</b></div>}
          </div>;
        })}
      </div>}
      <div className="between"><h3>Menu</h3>
        {shop.products.length > 8 && <input type="search" aria-label="Cari menu" placeholder="Cari menu" value={query} onChange={event => setQuery(event.target.value)} />}
      </div>
      <div className="items">{visible.map(product => <div key={product.name}>
        <span>{product.name}</span><span className="dots" /><strong>{money(product.price)}</strong>
      </div>)}</div>
      {!visible.length && <p>{query ? "Tidak ada menu yang cocok." : "Belum ada produk dalam katalog."}</p>}
      <small>Pratinjau demo · Tidak menerima pesanan atau pembayaran.</small>
    </section>
    {!!shop.versions.length && <details className="panel source">
      <summary>Riwayat versi katalog</summary>
      <div className="facts history">{[...shop.versions].reverse().map(v => <div key={v.version} className="between">
        <div><b>Versi {v.version} · {label(v.cause)}</b><p>{v.active.map(label).join(", ") || "Menu awal"}</p></div>
        <small>{time(v.at)}</small>
      </div>)}</div>
    </details>}
  </>;
}
