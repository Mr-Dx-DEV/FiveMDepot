// Editorial selections only. Never discover repositories or follow "latest" at runtime.
export interface FreeResource {
  slug: string;
  title: string;
  description: string;
  compatibility: string;
  requirements: string;
  licence: string;
  credit: string;
  repository: string;
  revision: string;
  release?: string;
  upstream?: string;
  note: string;
}

export const freeResources: FreeResource[] = [
  {
    slug:'employment-lb-phone', title:'Employment for LB Phone v1.2.0',
    description:'Switch jobs, clock in and out, and review payslips from LB Phone. The payday countdown updates after the first paycheck.',
    compatibility:'QBCore or QBox',
    requirements:'LB Phone, ox_lib, oxmysql and OneSync. The project reports testing with qb-core 1.3.0 and LB Phone 2.8.1. QBox support follows its documented API. On QBCore, snipe-multijob adds secondary jobs.',
    licence:'MIT', credit:'Mr-Dx-DEV', repository:'Employment-LB-Phone',
    revision:'6bad454b56787e3a7cb0c37bb2511e372865824f', release:'v1.2.0',
    note:'Use the neon_employment folder and keep payroll in observe mode during testing. LB Phone is a separate requirement. The release archive omits the root licence. Keep the linked copyright and licence notice with any copies and check the bundled font and UI notices.',
  },
  {
    slug:'devyn-backitems', title:'Devyn Backitems',
    description:'Display equipped items on a character’s back. Adjust model placement in BackItems.lua.',
    compatibility:'QBCore',
    requirements:'Requires qb-core and a spawn hook in qb-spawn. Check the integration instructions for qb-clothing or fivem-appearance if used.',
    licence:'GPL-3.0', credit:'devin-monro', repository:'devyn-backitems',
    revision:'a48684effb24ed54a5f25ada8217fc5ae75e2721', upstream:'devin-monro/devyn-backitems',
    note:'This community fork has no tagged release on GitHub. The original project does not offer support. Test spawn and clothing changes on a private server before use.',
  },
];
