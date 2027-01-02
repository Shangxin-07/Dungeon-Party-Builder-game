// The curator's line drawings follow stable find IDs, never the order in
// which this guild happened to explore the region.
export const sketches:Record<string,string>={
  thread:"M4 11h6a6 6 0 1 1 0 5H4zM12 9v4h4M3 4l2 3M10 3v3",
  well:"M12 2v5M8 7h8l2 6-6 9-6-9zM6 13h12M12 13v9",
  fever:"M4 6h13v8q0 6-7 6t-6-6zM17 8h2q6 0 0 6h-2M4 10h13M7 13l3 3 4-3",
  dyer:"M5 3h14v18H5zM8 3v18M12 17l4-9q-6 1-4 6l5-2",
  tower:"M5 22V2l15 3-4 4 4 4-15-3M8 6l6 1",
  smoke:"M12 2l9 5v10l-9 5-9-5V7zM3 7l18 10M3 17l18-10M12 2v20",
  queen:"M3 7l5 4 4-8 4 8 5-4-2 12H5zM5 16h14M12 10v3",
  list:"M4 3h16v18H4zM7 7h10M8 11v5m4-5v5m4-5v5m-9 0 10-5",
  ferry:"M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20M6 14h12l-3 3H9zM11 14V6l5 5h-5",
  market:"M6 15h12v4H6zM4 21h16M9 15v-3a5 5 0 1 1 6 0v3M10 6h4",
  debts:"M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1zM12 6v14M5 9h4M5 13h4M15 10l1 2 3-4",
  bell:"M10 3h4v11a4 4 0 1 1-4 0zM8 4h8M11 17h2",
  cellar:"M3 19l2-9h5l2 9zM13 19l2-6h5l2 6zM6 10V7a2 2 0 0 1 4 0v3M16 13v-2a2 2 0 0 1 4 0v2",
  charter:"M4 3h15q4 2 0 5V4M5 3v13M19 8v6M5 16h9q-2 2 0 5H5a2.5 2.5 0 0 1 0-5M8 7h8M8 11h5M19 15l3 2-3 4-3-4z",
  ice:"M3 8l9-6 9 6v8l-9 6-9-6zM8 10l4-3 4 3v4l-4 3-4-3zM3 8l5 2M16 14l5 2",
  diver:"M12 5a8 8 0 1 1 0 16 8 8 0 1 1 0-16M10 2h4M12 2v3M12 8v5l4 2",
  wolves:"M3 16V7a4 4 0 0 1 8 0v9a4 4 0 0 1-8 0M3 8l8 5M3 13l8-5M14 18V9a4 4 0 0 1 8 0v9a4 4 0 0 1-8 0M14 10l8 5M14 15l8-5",
  teeth:"M5 4h14l-2 7-6 10-1-9-5-2zM7 8h10",
  choir:"M6 3v6a6 6 0 0 0 12 0V3M12 15v7M10 22h4",
  drum:"M4 8q8-7 16 0v9q-8 7-16 0zM4 8q8 6 16 0M4 8l4 11 4-8 4 8 4-11",
  chorus:"M4 6h16M4 10h16M4 14h16M9 17V8l8-3v9M9 17a2 2 0 1 1-2-2h2M17 14a2 2 0 1 1-2-2h2",
  5:"M12 2a10 10 0 0 0 0 20zM16 3q10 9 0 18zM7 9v6",
  6:"M4 8l5 4 7-6q4-3 5 3v8H5q-5-4-1-9zM4 14h17",
  7:"M2 12l5-3q4-9 9 1l6-3-4 9q-6 6-11-2zM8 10h.4M11 14l4 1",
  8:"M3 5l9 2 9-2v14l-9 2-9-2zM12 7v14M6 13l2-2 2 2v3H6zM15 11l3-3",
  9:"M3 10h5a7 7 0 1 1 0 6H3zM15 10v3h3",
  10:"M4 3h16v18H4zM8 15V9a4 4 0 1 1 8 0v4M12 9v6M6 21l4-3 3 1 4-3",
  brooch:"M12 2a10 10 0 1 1 0 20 10 10 0 1 1 0-20M12 6l5 6-5 6-5-6zM2 12h5M17 12h5"
};

export function Exhibit({id,legend}:{id:string|number;legend?:boolean}){
  return <svg aria-hidden="true" className={legend?"exhibit legend":"exhibit"} width="30" height="30" viewBox="0 0 24 24">
    <path d={sketches[id]} stroke="currentColor" fill="none" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round"/>
  </svg>;
}
