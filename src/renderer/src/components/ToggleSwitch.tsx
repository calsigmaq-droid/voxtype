interface ToggleSwitchProps {
  checked: boolean
  disabled?: boolean
  onChange: (next: boolean) => void
}

export function ToggleSwitch({
  checked,
  disabled = false,
  onChange
}: ToggleSwitchProps): React.JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => !disabled && onChange(!checked)}
      className={`relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full transition ${
        disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'
      } ${checked ? 'bg-slate-900' : 'bg-slate-300'}`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
          checked ? 'translate-x-5' : 'translate-x-1'
        }`}
      />
    </button>
  )
}
