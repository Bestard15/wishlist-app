import Icon from "./Icon";

// La flecha del sistema se pega al borde y cambia en cada navegador: se dibuja la nuestra
export default function Select({ className = "", wrap = "", children, ...props }) {
  return (
    <span className={`relative block ${wrap}`}>
      <select {...props} className={`appearance-none w-full truncate cursor-pointer ${className}`}>{children}</select>
      <Icon name="down" size={16} className="absolute right-4 top-1/2 -translate-y-1/2 text-ink/50 pointer-events-none" />
    </span>
  );
}
