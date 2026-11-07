/** One thin line for administrators while maintenance is on (ADR 0011): everyone else never reaches a page. */
export function MaintenanceStrip({ locale }: { locale: string }) {
  const en = locale === "en";
  const href = en ? "/en/admin/maintenance" : "/admin/maintenance";
  return (
    <div
      role="status"
      style={{
        display: "flex", justifyContent: "center", gap: 12, padding: "6px 16px", background: "#f2c230", color: "#14110a",
        font: "700 13px/1.5 system-ui, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif", position: "relative", zIndex: 200,
      }}
    >
      <span>{en ? "Maintenance mode is on. Only administrators can use the site." : "점검 모드가 켜져 있습니다. 관리자만 접속할 수 있습니다."}</span>
      <a href={href} style={{ color: "inherit", textDecorationThickness: 2, textUnderlineOffset: 3 }}>
        {en ? "Manage" : "관리"}
      </a>
    </div>
  );
}
