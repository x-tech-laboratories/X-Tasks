import { useState, type FormEvent } from 'react'

import { confirm_dialog, Dialog, open_dialog } from '@x-tech-laboratories/x-app/web/react/dialog'
import { MenuButton } from '@x-tech-laboratories/x-app/web/react/menu_button'
import type { MenuItem } from '@x-tech-laboratories/x-app/web/react/menus'

import type { SavedView } from '../shared/settings.ts'
import { next_saved_view_name } from './saved_views.ts'

// ============================================================================
// Picker
// ============================================================================

interface SavedViewPickerProps {
  saved_views: SavedView[]
  open_view: SavedView | null
  // The sort, filters or grouping on screen differ from the open saved view's.
  has_changes: boolean
  on_open: (saved_id: string | null) => void
  on_save: () => void
  on_save_as: (name: string) => void
  on_rename: (name: string) => void
  on_revert: () => void
  on_delete: () => void
}

const DEFAULT_VALUE = ''

// Picks which of the view's saved sorts, filters and groupings is shown, with Default for the view's own, and saves, renames or deletes them.
export function SavedViewPicker(props: SavedViewPickerProps) {
  const { saved_views, open_view, has_changes } = props

  function ask_name(title: string, submit_label: string, start: string, on_name: (name: string) => void): void {
    open_dialog((close) => <NameDialog title={title} submit_label={submit_label} start={start} on_close={close} on_name={on_name} />)
  }

  function menu_items(): MenuItem[] {
    const save_as: MenuItem = { label: 'Save as new view…', run: () => ask_name('New saved view', 'Save', next_saved_view_name(saved_views), props.on_save_as) }
    if (!open_view) return [save_as]
    return [
      save_as,
      { label: 'Rename…', run: () => ask_name('Rename saved view', 'Rename', open_view.name, props.on_rename) },
      { label: 'Revert changes', disabled: !has_changes, run: props.on_revert },
      {
        label: 'Delete view…',
        danger: true,
        separator_before: true,
        run: () => confirm_dialog({
          title: 'Delete saved view',
          message: `Delete "${open_view.name}"? The view goes back to its default sort, filters and grouping.`,
          confirm_label: 'Delete',
          danger: true,
          run: async () => props.on_delete()
        })
      }
    ]
  }

  return (
    <div className="saved_view_picker">
      {saved_views.length > 0 && (
        <select
          className={open_view ? 'active' : undefined}
          value={open_view?.id ?? DEFAULT_VALUE}
          onChange={(event) => props.on_open(event.currentTarget.value || null)}
          aria-label="Saved view"
          title="Show one of this view's saved sorts, filters and groupings"
        >
          <option value={DEFAULT_VALUE}>Default</option>
          {saved_views.map((saved) => (
            <option key={saved.id} value={saved.id}>
              {saved.name}
            </option>
          ))}
        </select>
      )}
      {open_view && has_changes && (
        <button onClick={props.on_save} title={`Keep this sort, filters and grouping in "${open_view.name}"`}>
          Save view
        </button>
      )}
      <MenuButton label="Saved views" items={menu_items} />
    </div>
  )
}

// ============================================================================
// Name dialog
// ============================================================================

function NameDialog({ title, submit_label, start, on_close, on_name }: { title: string; submit_label: string; start: string; on_close: () => void; on_name: (name: string) => void }) {
  const [name, set_name] = useState(start)

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    if (!name.trim()) return
    on_name(name.trim())
    on_close()
  }

  return (
    <Dialog title={title} on_close={on_close} form={{ on_submit: submit, submit_label, submit_disabled: !name.trim() }}>
      <label className="field">
        <span className="field-label">Name</span>
        <input value={name} onChange={(event) => set_name(event.currentTarget.value)} autoFocus onFocus={(event) => event.currentTarget.select()} />
      </label>
    </Dialog>
  )
}
