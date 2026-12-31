// Normal builds have no listing data source. Only the explicit in-memory
// loopback review replaces this module.
export interface RecordView {
  path:string;
  title:string;
  description:string;
  category:string;
  compatibility:string;
  cents:number|null;
  source:string;
  notice:string;
  requirements?:string;
  revision?:string;
  licence?:string;
}
export const records:readonly RecordView[]=[];
