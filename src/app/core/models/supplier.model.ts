/** A supplier the garage orders from on its website (side panel of the shopping list) */
export interface Supplier {
  id: string;
  name: string;
  /** Its website, opened in a new tab */
  url: string;
}
