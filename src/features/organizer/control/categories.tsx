'use client';

import { Panel } from '@/components/ui/primitives';
import { Field, formValues } from '@/features/ops/kit';

type Category = { id: string; name: string; nameEn: string; proposedSeats: number; archived: boolean };
type Run = (type: string, payload: Record<string, unknown>) => Promise<unknown>;

export function Categories({ categories, run }: { categories: Category[]; run: Run }) {
  function form(category?: Category) {
    return (
      <form className="grid items-end gap-3 border-b border-line py-4 sm:grid-cols-2 xl:grid-cols-[1fr_2fr_2fr_6rem_auto_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          void run('saveCategory', { ...formValues(e.currentTarget), create: !category });
        }}>
        <Field label="Чиглэлийн код"><input className="input" name="id" required pattern="[a-z][a-z0-9\-]{0,39}" readOnly={!!category} defaultValue={category?.id} /></Field>
        <Field label="Монгол нэр"><input className="input" name="name" required maxLength={70} defaultValue={category?.name} /></Field>
        <Field label="Англи нэр"><input className="input" name="nameEn" required maxLength={70} defaultValue={category?.nameEn} /></Field>
        <Field label="Суудал"><input className="input" type="number" data-num name="proposedSeats" required min={0} max={10000} defaultValue={category?.proposedSeats ?? 0} /></Field>
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="archived" defaultChecked={category?.archived} /> Архивлах</label>
        <button type="submit" className="btn btn-sm btn-outline">{category ? 'Хадгалах' : 'Нэмэх'}</button>
      </form>
    );
  }
  return <Panel title="Бүтээлийн чиглэл">
    <p className="text-sm text-muted">Архивласан чиглэлд шинэ оролцогч бүртгэхгүй. Өмнөх бүртгэл, төсөл, үр дүн хадгалагдана.</p>
    {categories.map((category) => <div key={category.id}>{form(category)}</div>)}
    {form()}
  </Panel>;
}
