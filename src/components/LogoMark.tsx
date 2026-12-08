export function LogoMark() {
  return (
    <svg className="logo-mark" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 8c10 13 17 22 17 32a17 17 0 0 1-34 0c0-10 7-19 17-32z" />
      <path className="leaf" d="M32 50V33m0 6c-5-1-8-4-8-9 5 0 8 3 8 9zm0-3c5-1 8-4 8-9-5 0-8 3-8 9z" />
    </svg>
  );
}

export function Brand() {
  return (
    <>
      <LogoMark />
      <span>Harvest<b>Pod</b></span>
    </>
  );
}
