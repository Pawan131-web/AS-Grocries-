import CATALOG from '../server/data/kathmandu_catalog.json';

export const rs = n => 'Rs. ' + Number(n || 0).toLocaleString('en-IN');
export const IMG = {
    redbull: '/Image/0b50698673686408b65e74c5e6f957e2.jpg',
    grocery: '/Image/0ecd0786e139032ab1002d7e4dfda72a.jpg',
    kitkat: '/Image/1104045bb1f71e45f3742323117d13af.jpg',
    silk: '/Image/164449dab94eedb84f7bdc947e5fe683.jpg',
    cart: '/Image/266404313e816b3e3b62ab9601125fbb.jpg',
    cola: '/Image/34e79cf59224ac81fa60a59649ba961f.jpg',
    chocDisplay: '/Image/5a589fdad8fa765bfd5fad2bfb84d110.jpg',
    chocShelf: '/Image/5ffffb8cafad2f318902ea48434f58d4.jpg',
    laysBlue: '/Image/644e308173b95ed26f83ef724d6d20a2.jpg',
    kitkatPoster: '/Image/6e3587fec37bcbe99e812f0e8fec90e1.jpg',
    kurkure: '/Image/70917e6c6db97bb3f01bb7975e2bdf9f.jpg',
    laysShelf: '/Image/7172826969b8038bdc6c59e6e56a0477.jpg',
    drinksFridge: '/Image/7e17f7f52856d1fad1d56a119d07131d.jpg',
    sprite: '/Image/94258f9888244692fe889e1e19def5c0.jpg',
    pringles: '/Image/9c4fa8628732b6ccb88c716058b27ff1.jpg',
    noodles: '/Image/b50fc87ebf7f1e1edc576d40443101e9.jpg',
    candyCounter: '/Image/ccf68ab92731423c7212f40378497604.jpg',
    snacksShelf: '/Image/daad30deec39b333fa7789918e2ac791.jpg',
    laysGreen: '/Image/dabd9e8c837961167b47632a43c92136.jpg',
    snickers: '/Image/f2fc735aa5eb98332fece69e3b304dfd.jpg'
};
const WEB = {
    juice: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/fd/Orange_juice_1.jpg/330px-Orange_juice_1.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
    orange: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/67/Orange_juice_1_edit1.jpg/960px-Orange_juice_1_edit1.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    cookies: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6c/Kekse_--_2021_--_9362.jpg/960px-Kekse_--_2021_--_9362.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    creamBiscuits: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/93/McVitie%27s_chocolate_digestive_biscuit.jpg/960px-McVitie%27s_chocolate_digestive_biscuit.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    candy: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/10/Candy_in_Damascus.jpg/330px-Candy_in_Damascus.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
    momo: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/9a/Steamed_Momos_-_KOLKATA.jpg/960px-Steamed_Momos_-_KOLKATA.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    milk: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a5/Glass_of_Milk_%2833657535532%29.jpg/330px-Glass_of_Milk_%2833657535532%29.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
    butter: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d3/%C5%A0v%C3%A9dsk%C3%BD_kol%C3%A1%C4%8D_naruby_904_%28cropped%29.JPG/330px-%C5%A0v%C3%A9dsk%C3%BD_kol%C3%A1%C4%8D_naruby_904_%28cropped%29.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
    rice: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ae/Grano_de_arroz_basmati_integral%2C_2020-06-12%2C_DD_01-11_FS.jpg/960px-Grano_de_arroz_basmati_integral%2C_2020-06-12%2C_DD_01-11_FS.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    oil: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/12/Flat_toothed_salad_oil_bottle_filter.jpg/960px-Flat_toothed_salad_oil_bottle_filter.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    dishwash: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4c/Tesco_and_Sainsburys_own_dishwashing_liquid.jpg/960px-Tesco_and_Sainsburys_own_dishwashing_liquid.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    tissue: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/27/Stacked_rolls_of_toilet_paper%2C_Tunnicliff%27s_Tavern.jpg/960px-Stacked_rolls_of_toilet_paper%2C_Tunnicliff%27s_Tavern.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail',
    salt: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7c/Rock_salt_%28halitite%29_%28Billianwala_Salt_Member%2C_Salt_Range_Formation%2C_Ediacaran_to_Lower_Cambrian%3B_Khewra_Salt_Mine%2C_Salt_Range%2C_Pakistan%29_14.jpg/330px-Rock_salt_%28halitite%29_%28Billianwala_Salt_Member%2C_Salt_Range_Formation%2C_Ediacaran_to_Lower_Cambrian%3B_Khewra_Salt_Mine%2C_Salt_Range%2C_Pakistan%29_14.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
    tea: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d2/Zhu-Ye-Qing-Tea-03.jpg/960px-Zhu-Ye-Qing-Tea-03.jpg?utm_source=commons.wikimedia.org&utm_campaign=imageinfo&utm_content=thumbnail'
};
export const CATS = CATALOG.categories.map(c => [c.slug, c.name, c.image]);
export const BRANDS = [...new Set(CATALOG.products.map(p => p.brand).filter(Boolean))].sort().map(b => [b, '']);
export const P = CATALOG.products.map((p, idx) => ({
    id: idx + 1,
    sku: p.sku,
    name: p.name,
    slug: p.slug,
    cat: p.cat,
    brand: p.brand || 'Annapurna Suppliers',
    price: p.price,
    old: p.old || 0,
    img: p.img,
    images: p.images && p.images.length ? p.images : [p.img],
    weight: p.weight || '',
    pop: idx < 24 ? 90 : 55,
    isNew: idx < 12 ? 1 : 0,
    stock: p.stock ?? 50,
    desc: p.desc,
    shelfLife: undefined,
    origin: undefined,
    storage: undefined,
    ingredients: undefined,
    variants: undefined
}));
export const SLIDES = [
    { title: 'Refresh Your Day', sub: 'Cold drinks and juices for every thirst.', cta: 'Shop Cold Drinks', img: IMG.cola, to: 'products-cold-drinks', left: '#4d2419', right: '#b45309' },
    { title: 'Everyday Essentials', sub: 'Groceries and household items delivered fresh.', cta: 'Shop Essentials', img: IMG.grocery, to: 'products', left: '#153d28', right: '#1f6f43' },
    { title: 'Snacks & Sweet Treats', sub: 'Chips, biscuits and chocolates your family loves.', cta: 'Shop Snacks', img: IMG.kitkat, to: 'products-snacks', left: '#53102b', right: '#9d174d' },
    { title: 'New Arrivals Weekly', sub: 'Discover the latest snacks, teas and daily staples.', cta: 'Shop New Arrivals', img: IMG.kurkure, to: 'products-new', left: '#12324f', right: '#1e5a8a' }
];
export const catName = s => (CATS.find(c => c[0] === s) || [])[1] || s;
export const load = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d } catch (e) { return d } };
export const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } };
export const go = h => { location.hash = h };
