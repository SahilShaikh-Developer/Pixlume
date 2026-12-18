import { Button } from '../ui/Button.jsx';
import { MaterialIcon } from '../ui/MaterialIcon.jsx';

export function ToolWorkspaceHeader({
  title,
  subtitle,
  onChangeImage,
  changeImageLabel = 'Change Image',
  extraActions = null,
}) {
  return (
    <div className="flex flex-col justify-between gap-gutter-md sm:flex-row sm:items-center">
      <div>
        <h1 className="text-headline-lg-mobile font-bold text-on-surface md:text-headline-md">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-body-md text-on-surface-variant">{subtitle}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-gutter-sm">
        {extraActions}
        {onChangeImage && (
          <Button variant="secondary" onClick={onChangeImage}>
            <MaterialIcon name="upload_file" size="text-[18px]" />
            {changeImageLabel}
          </Button>
        )}
      </div>
    </div>
  );
}
