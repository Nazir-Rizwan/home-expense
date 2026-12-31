"use client";
/**
 * Pick a person from the People list, or type a new name to add them on the fly.
 */
import { save } from "@/offline/repo";
import { useTable } from "@/offline/hooks";
import { Field, Input, Select } from "./ui";

const NEW = "__new__";

export type PersonChoice = { id: string; newName: string }; // id "" = nobody, "__new__" = new person

export function PersonSelect({
  label = "Person",
  value,
  onChange,
  optional = false,
}: {
  label?: string;
  value: PersonChoice;
  onChange: (value: PersonChoice) => void;
  optional?: boolean;
}) {
  const people = useTable("people");
  const sorted = [...(people ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="space-y-2">
      <Field label={label}>
        <Select value={value.id} onChange={(e) => onChange({ ...value, id: e.target.value })} required={!optional}>
          <option value="">{optional ? "— None —" : "Select a person"}</option>
          {sorted.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
          <option value={NEW}>＋ Add new person…</option>
        </Select>
      </Field>
      {value.id === NEW && (
        <Input placeholder="New person's name" value={value.newName} onChange={(e) => onChange({ ...value, newName: e.target.value })} required autoFocus />
      )}
    </div>
  );
}

/** Returns the chosen person's id, creating the person first if needed. */
export async function resolvePerson(choice: PersonChoice): Promise<string | null> {
  if (choice.id === NEW) {
    const person = await save("people", { name: choice.newName, phone: null, note: null });
    return person.id;
  }
  return choice.id || null;
}
