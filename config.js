/* Personalize esta configuração antes de publicar. WhatsApp deve conter DDI + DDD + número, somente dígitos. */
window.STORE_CONFIG = {
  supabaseUrl: "https://rpvjranozszjitoacgzc.supabase.co", // URL do projeto Supabase
  supabaseAnonKey: "sb_publishable_GEvcAcrhC09G8ES8078LIw_vZyABEr2", // chave pública; nunca use service_role aqui
  whatsapp: "558592917938", // 55 + DDD 85 + telefone informado
  deliveryFee: 2, // taxa fixa de entrega em reais
  creamFlavorPrice: 3,
  cardFee: 1,
  additionalPrices: {}, // Ex.: { "Granola": 2, "Banana": 2 }
  flavors: [], // Sabores gerais, se forem oferecidos em outros produtos.
  creamFlavors: ["Ninho", "Ninho com Nutella", "Morango", "Chocotella"],
  bottleFlavors: ["Creme de maracujá", "Creme de morango", "Leite em pó", "Paçoca"],
  products: [
    { id: "acai", name: "Açaí e cremes", category: "Açaí", description: "Açaí cremoso com a combinação que você escolher. Escolher um sabor de creme acrescenta R$ 3,00.", sizes: [{ label: "200 ml", price: 10 }, { label: "300 ml", price: 15 }, { label: "500 ml", price: 20 }] },
    { id: "creme", name: "Só creme", category: "Cremes", description: "Uma base bem cremosa pra deixar cada colherada especial. Escolher um sabor de creme acrescenta R$ 3,00.", sizes: [{ label: "200 ml", price: 12 }, { label: "300 ml", price: 16 }, { label: "500 ml", price: 20 }] },
    { id: "garrafinha", name: "Garrafinha", category: "Garrafinhas", description: "Seu sabor favorito em uma versão prática e geladinha.", sizes: [{ label: "200 ml", price: 12 }, { label: "300 ml", price: 15 }] }
  ],
  addOns: ["Granola", "Jujuba", "Gotas de chocolate", "Disquete", "Farinha láctea", "Marshmallows", "Leite em pó", "Canudinho", "Amendoim", "Ovomaltine", "Paçoca", "Bis", "Chocoball", "Sucrilhos", "Flocos de arroz"],
  toppings: ["Leite condensado", "Morango", "Chocolate"],
  fruits: ["Banana"]
};
