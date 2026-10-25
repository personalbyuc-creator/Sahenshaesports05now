import React, { useEffect, useState } from 'react';

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'type'> & {
  value: number | string | undefined | null;
  /** allow decimals (default: true) */
  decimal?: boolean;
};

const toText = (v: Props['value']): string => (v === undefined || v === null || v === '' || Number(v) === 0 ? '' : String(v));

/**
 * Number field that behaves like a normal text box: you can delete every digit (the box becomes empty and
 * the value is 0), no stuck "0" and no "020" when typing. Drop-in replacement for <input type="number">:
 * `onChange` still receives an event whose `target.value` is the typed number as a string.
 */
export const NumInput: React.FC<Props> = ({ value, onChange, decimal = true, placeholder, ...rest }) => {
  const [text, setText] = useState<string>(() => toText(value));

  // keep in sync when the parent changes the value (e.g. quick-amount chips)
  useEffect(() => {
    if (Number(text || 0) !== Number(value || 0)) setText(toText(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <input
      {...rest}
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      autoComplete="off"
      placeholder={placeholder ?? '0'}
      value={text}
      onChange={(e) => {
        let v = e.target.value.replace(decimal ? /[^0-9.]/g : /[^0-9]/g, '');
        const firstDot = v.indexOf('.');
        if (firstDot !== -1) v = v.slice(0, firstDot + 1) + v.slice(firstDot + 1).replace(/\./g, '');
        v = v.replace(/^0+(?=\d)/, ''); // "020" -> "20"
        setText(v);
        onChange?.({ ...e, target: { ...e.target, value: v }, currentTarget: { ...e.currentTarget, value: v } } as any);
      }}
    />
  );
};
