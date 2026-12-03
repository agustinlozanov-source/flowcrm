import clsx from 'clsx'

export default function Campo({ etiqueta, ayuda, children, ancho }) {
  return (
    <label className={clsx('block', ancho)}>
      <span className="block text-[11.5px] font-semibold text-secondary mb-1">{etiqueta}</span>
      {children}
      {ayuda && <span className="block text-[11px] text-tertiary mt-1">{ayuda}</span>}
    </label>
  )
}
