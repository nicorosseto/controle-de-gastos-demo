import { useState } from "react";
import { parseBrDate } from "../preview/dates.js";
export default function DateField({ name, label, initial, onDateChange }) {
  const [value, setValue] = useState(
    initial ? initial.split("-").reverse().join("/") : "",
  );
  return (
    <label>
      {label}
      <input
        name={name}
        aria-label={label}
        aria-describedby={`${name}-format`}
        type="text"
        inputMode="numeric"
        placeholder="dd/mm/aaaa"
        maxLength={10}
        value={value}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, "").slice(0, 8);
          const formatted =
            digits.slice(0, 2) +
            (digits.length > 2 ? "/" + digits.slice(2, 4) : "") +
            (digits.length > 4 ? "/" + digits.slice(4) : "");
          setValue(formatted);
          if (parseBrDate(formatted) !== null)
            onDateChange?.(parseBrDate(formatted));
          event.target.setCustomValidity(
            parseBrDate(formatted) === null
              ? "Informe uma data válida em dd/mm/aaaa."
              : "",
          );
        }}
      />
      <small id={`${name}-format`}>Formato: dd/mm/aaaa</small>
    </label>
  );
}
