/** A user's picture, or the first letter of their name on a green circle. Works in server and client components. */
export function Avatar({ user, size = 32 }: { user: { name: string; email: string; avatarUrl: string }; size?: number }) {
  const letter = (user.name || user.email)[0]?.toUpperCase() ?? "?";
  if (user.avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- remote Google avatar, no need for image optimization
      <img
        src={user.avatarUrl}
        alt=""
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full bg-emerald-100 font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
    >
      {letter}
    </span>
  );
}
