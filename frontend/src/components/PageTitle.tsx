"use client";

import { useEffect } from "react";

/** Sets the browser tab title on pages whose name is only known once data
 *  has loaded (strain, grower, profile...). Static pages use metadata in a
 *  layout.tsx instead. */
export default function PageTitle({ title }: { title?: string | null }) {
  useEffect(() => {
    if (title) document.title = `${title} · DataStrain`;
  }, [title]);
  return null;
}
