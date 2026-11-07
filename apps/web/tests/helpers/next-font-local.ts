/** Test stand-in for `next/font/local`, which only exists inside the Next compiler: same shape, no font loading. */
export default function localFont() {
  return { className: "", variable: "", style: { fontFamily: "" } };
}
