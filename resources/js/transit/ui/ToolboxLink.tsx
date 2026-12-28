declare const __TOOLBOX_URL__: string;

export function ToolboxLink() {
  if (typeof __TOOLBOX_URL__ !== 'string' || !__TOOLBOX_URL__) return null;
  return (
    <a href={__TOOLBOX_URL__} target="_blank" rel="noopener noreferrer"
       className="toolbox-link" aria-label="Find tools and apps on vxcv (opens in a new tab)" title="Find tools and apps on vxcv (opens in a new tab)">
      vxcv<span aria-hidden="true">↗</span>
    </a>
  );
}
