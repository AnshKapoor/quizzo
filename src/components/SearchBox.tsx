interface Props {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}

/** A search field with a clear button. */
export function SearchBox({ value, onChange, placeholder }: Props) {
  return (
    <div className="search-box">
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && value) {
            e.preventDefault();
            onChange('');
          }
        }}
      />
      {value && (
        <button type="button" className="icon-btn" title="Clear search" aria-label="Clear search" onClick={() => onChange('')}>
          ✕
        </button>
      )}
    </div>
  );
}
