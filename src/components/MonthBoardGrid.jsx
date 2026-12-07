import GridLayout, { useContainerWidth } from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";

const gridConfig = { cols: 12, rowHeight: 38, margin: [14, 14], containerPadding: [0, 0], maxRows: 90 };

export default function MonthBoardGrid({ layout, editable, onSave, renderBoard }) {
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
  const ordered = [...layout].sort((a, b) => a.y - b.y || a.x - b.x);
  function save(items) {
    onSave(items.map(({ i, x, y, w, h }) => ({ i, x, y, w, h })));
  }
  return <div ref={containerRef} className="panel-groups month-board-grid">
    {mounted && <GridLayout width={width} gridConfig={gridConfig}
      layout={ordered.map((item) => ({ ...item, minW: 3, minH: 4, maxH: 24 }))}
      dragConfig={{ enabled: editable, handle: ".board-desktop-heading" }}
      resizeConfig={{ enabled: editable, handles: ["se"] }}
      onDragStop={save} onResizeStop={save}>
      {ordered.map(({ i }) => <div key={i} data-board={i}>{renderBoard(i)}</div>)}
    </GridLayout>}
  </div>;
}
