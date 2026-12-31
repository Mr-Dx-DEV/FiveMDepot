// Navigation vocabulary only. Never derive stock, pricing or permissions from a game.
export const games = {
  fivem: ['FiveM', ['Maps', 'Scripts', 'Vehicles', 'Clothing', 'Free items']],
  redm: ['RedM', ['Maps', 'Scripts', 'Horses', 'Wagons', 'Outfits', 'Free items']],
  minecraft: ['Minecraft', ['Worlds', 'Resource packs', 'Server tools', 'Free items']],
  terraria: ['Terraria', ['Worlds', 'Texture packs', 'Server tools', 'Free items']],
  valheim: ['Valheim', ['Worlds', 'Builds', 'Server tools', 'Free items']],
  luanti: ['Luanti', ['Maps', 'Textures', 'Server tools', 'Free items']],
  rust: ['Rust', ['Maps', 'Prefabs', 'Server tools', 'Free items']],
  ark: ['ARK', ['Maps', 'Structures', 'Server tools', 'Free items']],
  factorio: ['Factorio', ['Blueprints', 'Scenarios', 'Server tools', 'Free items']]
};

// Use native disclosures so keyboard, touch and script-free navigation agree.
export function gameMenu(d,game) {
  const [name,labels] = games[game];
  const section = d.createElement('section');
  section.className = 'wrap kq-categories';
  section.innerHTML = `<a href="/store/#games">← All games</a>
    <h1></h1><p>Category preview only. No products are listed and purchases are closed.</p>
    <div class="kq-options"></div>
    <a href="/support/">Visit support ↗</a>`;
  section.querySelector('h1').textContent = name+' categories';
  for (const label of labels) {
    const item = d.createElement('details');
    item.setAttribute('name','game-category');
    item.innerHTML = '<summary><strong></strong><span>0 items</span></summary><p></p>';
    item.querySelector('strong').textContent = label;
    item.querySelector('p').textContent = name+' · '+label+' — No listings. Downloads and purchases are unavailable.';
    section.querySelector('.kq-options').append(item);
  }
  return section;
}
