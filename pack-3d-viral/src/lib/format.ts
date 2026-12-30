export const brl = (cents: number) => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const brlParts = (cents: number) => { const [i, d] = (cents / 100).toFixed(2).split('.'); return { int: Number(i).toLocaleString('pt-BR'), dec: d }; };
