// Seed the running dev server with diverse deep-tech abstracts for testing.
const BASE = process.env.BASE || "http://localhost:3100";

const items = [
  {
    title: "Solid-state electrolytes for high-energy lithium metal batteries",
    sourceType: "pdf",
    authors: ["Goodenough", "Park"],
    year: 2025,
    url: "https://arxiv.org/abs/2501.00001",
    content:
      "Solid-state electrolytes promise safer and higher-energy lithium metal batteries by replacing flammable liquid electrolytes. Garnet-type Li7La3Zr2O12 exhibits high ionic conductivity at room temperature. Dendrite penetration at the lithium-electrolyte interface remains a critical failure mode. Interfacial engineering with thin buffer layers suppresses dendrite growth and lowers interfacial resistance. Sulfide electrolytes achieve the highest conductivity but are sensitive to moisture. Scalable processing remains the key barrier to commercialization.",
  },
  {
    title: "Surface codes and the threshold for fault-tolerant quantum computing",
    sourceType: "article",
    authors: ["Fowler"],
    year: 2024,
    url: "https://arxiv.org/abs/2401.00002",
    content:
      "Quantum error correction protects fragile qubits from decoherence by encoding logical information across many physical qubits. The surface code is a leading topological code with a high error threshold near one percent. Logical error rates fall exponentially as the code distance increases, provided physical error rates stay below threshold. Recent superconducting processors demonstrate below-threshold operation, a milestone toward fault-tolerant quantum computing. Magic state distillation supplies the non-Clifford gates required for universality.",
  },
  {
    title: "CRISPR base editing for precise correction of point mutations",
    sourceType: "pdf",
    authors: ["Liu", "Komor"],
    year: 2023,
    url: "https://www.nature.com/articles/crispr-base",
    content:
      "Base editors enable precise single-nucleotide changes without inducing double-strand breaks. A catalytically impaired Cas9 is fused to a deaminase that converts one base to another within a narrow editing window. Adenine base editors correct pathogenic point mutations associated with genetic disease. Off-target editing and bystander edits remain challenges for therapeutic translation. Prime editing extends the scope to insertions and deletions with a reverse transcriptase fused to Cas9 nickase.",
  },
  {
    title: "Confinement scaling in tokamak fusion plasmas",
    sourceType: "article",
    authors: ["ITER Team"],
    year: 2022,
    url: "https://example.org/tokamak",
    content:
      "Magnetic confinement fusion in tokamaks aims to sustain a burning plasma where fusion self-heating dominates. The energy confinement time scales with plasma current and machine size according to empirical scaling laws. Turbulent transport driven by microinstabilities sets the achievable confinement. Divertor heat exhaust and tritium breeding are central engineering challenges for a power plant. High-temperature superconducting magnets enable stronger fields in compact devices.",
  },
  {
    title: "Perovskite solar cells: efficiency and stability trade-offs",
    sourceType: "pdf",
    authors: ["Snaith"],
    year: 2025,
    url: "https://example.org/perovskite",
    content:
      "Metal halide perovskite solar cells have reached certified efficiencies above 26 percent. Solution processing enables low-cost fabrication on flexible substrates. Long-term stability under heat, moisture, and illumination remains the principal obstacle to commercialization. Mixed-cation and 2D/3D heterostructures improve operational stability. Tandem perovskite-silicon cells push efficiency beyond the single-junction limit.",
  },
  {
    title: "Sulfide electrolyte processing under dry-room conditions",
    sourceType: "pdf",
    authors: ["Park", "Kim"],
    year: 2025,
    url: "https://example.org/sulfide",
    content:
      "Sulfide solid electrolytes such as Li6PS5Cl offer high lithium ionic conductivity but degrade on exposure to moisture, releasing hydrogen sulfide. Dry-room processing and protective coatings mitigate degradation during electrode and electrolyte fabrication. We report a slurry process that preserves conductivity while enabling scalable manufacturing of solid-state battery cells. Interfacial contact between the sulfide electrolyte and the cathode governs rate capability.",
  },
  {
    title: "Operando imaging of lithium dendrite nucleation",
    sourceType: "article",
    authors: ["Park"],
    year: 2024,
    url: "https://example.org/operando",
    content:
      "We use operando X-ray microscopy to image lithium dendrite nucleation at the electrolyte interface during plating. Dendrite initiation correlates with local current focusing at grain boundaries and voids. Higher stack pressure and smoother interfaces delay dendrite penetration in solid-state lithium batteries. The conductivity of the electrolyte and interfacial resistance jointly determine the critical current density.",
  },
  {
    title: "Garnet oxide electrolyte ionic conductivity in lithium batteries",
    sourceType: "pdf",
    authors: ["Wang"],
    year: 2023,
    url: "https://example.org/garnet",
    content:
      "Garnet-type Li7La3Zr2O12 oxide solid electrolytes exhibit high lithium ionic conductivity and a wide electrochemical stability window. Grain boundary resistance limits the total conductivity of the electrolyte. Doping with aluminum or tantalum stabilizes the cubic garnet phase and raises conductivity. Suppressing lithium dendrite penetration at the electrolyte interface is essential for solid-state batteries.",
  },
];

const r = await fetch(`${BASE}/api/items`, { method: "GET" });
const before = (await r.json()).count;

let ok = 0;
for (const it of items) {
  const res = await fetch(`${BASE}/api/items`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(it),
  });
  const data = await res.json();
  if (res.ok) {
    ok++;
    console.log(`+ #${data.item.id} ${data.item.title.slice(0, 40)}… tags=${data.item.tags.join(",")}`);
  } else {
    console.error("FAIL", data);
  }
}
console.log(`\nseeded ${ok}/${items.length} (had ${before} before)`);
