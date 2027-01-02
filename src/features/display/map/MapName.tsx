const RULE = 'mt-10 h-[3px] w-56 shrink from-transparent to-white/80'

/** The name of the map, still at the top while the map moves under it. */
export function MapName({ name }: { name: string }) {
  return (
    <div className="absolute inset-x-0 top-0 flex items-start justify-center gap-10 bg-linear-to-b from-black/75 to-transparent px-16 pt-8 pb-24">
      <span aria-hidden="true" className={`bg-linear-to-r ${RULE}`} />
      <h2 className="max-w-[1300px] text-center font-display text-[60px] leading-tight font-bold tracking-[0.06em] text-balance text-white [text-shadow:0_3px_8px_rgb(0_0_0/0.9),0_0_22px_rgb(0_0_0/0.6)]">
        {name}
      </h2>
      <span aria-hidden="true" className={`bg-linear-to-l ${RULE}`} />
    </div>
  )
}
