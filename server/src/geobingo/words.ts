import { randomBytes, randomInt } from "node:crypto";

type Text = string | { en: string; de: string };
export type Word = { id: string; word: Text };
export const LANGUAGES = ["en", "de"] as const;
export type Language = (typeof LANGUAGES)[number];

// One prompt per line: English|German
const LIST = `
red car|rotes Auto
yellow car|gelbes Auto
pink car|pinkes Auto
convertible|Cabrio
vintage car|Oldtimer
broken down car|kaputtes Auto
car without wheels|Auto ohne Räder
police car|Polizeiauto
ambulance|Krankenwagen
fire truck|Feuerwehrauto
garbage truck|Müllwagen
tractor|Traktor
excavator|Bagger
crane|Kran
school bus|Schulbus
double-decker bus|Doppeldeckerbus
taxi|Taxi
camper van|Wohnmobil
limousine|Limousine
ice cream truck|Eiswagen
motorcycle|Motorrad
scooter|Roller
rickshaw|Rikscha
horse carriage|Pferdekutsche
three people on one motorcycle|drei Leute auf einem Motorrad
overloaded truck|überladener Lkw
bicycle|Fahrrad
tandem bicycle|Tandem
person on a skateboard|Person auf einem Skateboard
wheelchair|Rollstuhl
train|Zug
tram|Straßenbahn
cable car|Seilbahn
railway crossing|Bahnübergang
airplane|Flugzeug
helicopter|Hubschrauber
hot air balloon|Heißluftballon
sailing boat|Segelboot
shipwreck|Schiffswrack
canoe|Kanu
ferry|Fähre
lighthouse|Leuchtturm
windmill|Windmühle
wind turbine|Windrad
water tower|Wasserturm
castle|Burg
church|Kirche
mosque|Moschee
buddhist temple|buddhistischer Tempel
synagogue|Synagoge
pyramid|Pyramide
skyscraper|Wolkenkratzer
log cabin|Blockhütte
treehouse|Baumhaus
thatched roof|Reetdach
abandoned house|verlassenes Haus
house on stilts|Haus auf Stelzen
pink house|pinkes Haus
blue door|blaue Tür
spiral staircase|Wendeltreppe
balcony full of plants|Balkon voller Pflanzen
broken window|kaputtes Fenster
building under construction|Gebäude im Bau
scaffolding|Baugerüst
greenhouse|Gewächshaus
barn|Scheune
silo|Silo
fountain|Springbrunnen
statue of a person|Statue einer Person
statue of an animal|Tierstatue
person on a horse statue|Reiterstatue
cannon|Kanone
tank|Panzer
cemetery|Friedhof
playground|Spielplatz
swing|Schaukel
slide|Rutsche
trampoline|Trampolin
bouncy castle|Hüpfburg
swimming pool|Schwimmbad
football pitch|Fußballplatz
basketball hoop|Basketballkorb
tennis court|Tennisplatz
golf course|Golfplatz
skate park|Skatepark
ferris wheel|Riesenrad
roller coaster|Achterbahn
stadium|Stadion
bridge|Brücke
suspension bridge|Hängebrücke
tunnel|Tunnel
roundabout|Kreisverkehr
zebra crossing|Zebrastreifen
traffic jam|Stau
traffic cone|Verkehrshütchen
stop sign|Stoppschild
animal warning sign|Schild mit Tierwarnung
sign with a typo|Schild mit Rechtschreibfehler
speed limit sign|Tempolimit-Schild
bent street sign|verbogenes Straßenschild
neon sign|Leuchtreklame
billboard with a face|Plakat mit einem Gesicht
graffiti|Graffiti
mural|Wandgemälde
mosaic|Mosaik
phone booth|Telefonzelle
red mailbox|roter Briefkasten
fire hydrant|Hydrant
trash can|Mülleimer
overflowing trash can|überquellender Mülleimer
park bench|Parkbank
sofa outside|Sofa im Freien
mattress outside|Matratze im Freien
bathtub outside|Badewanne im Freien
toilet outside|Toilette im Freien
shopping cart|Einkaufswagen
lost shoe|verlorener Schuh
laundry hanging outside|Wäsche auf der Leine
clock|Uhr
flag|Flagge
rainbow flag|Regenbogenflagge
pirate flag|Piratenflagge
satellite dish|Satellitenschüssel
solar panels|Solaranlage
power lines|Stromleitungen
messy cables|Kabelsalat
antenna mast|Funkmast
security camera|Überwachungskamera
vending machine|Automat
gas station|Tankstelle
electric car charging|ladendes Elektroauto
car wash|Autowaschanlage
supermarket|Supermarkt
butcher shop|Metzgerei
bakery|Bäckerei
flower shop|Blumenladen
barber shop|Friseur
tattoo studio|Tattoostudio
toy store|Spielzeugladen
book shop|Buchladen
pharmacy|Apotheke
hospital|Krankenhaus
school|Schule
library|Bibliothek
bank|Bank
casino|Casino
cinema|Kino
museum|Museum
hotel|Hotel
fast food restaurant|Fast-Food-Restaurant
food truck|Foodtruck
market stall|Marktstand
fruit stand|Obststand
outdoor cafe|Straßencafé
beer advertisement|Bierwerbung
cola advertisement|Cola-Werbung
closed shop|geschlossener Laden
dog|Hund
two dogs|zwei Hunde
person walking a dog|Person mit Hund an der Leine
cat|Katze
cat on a roof|Katze auf einem Dach
cow|Kuh
sheep|Schaf
goat|Ziege
horse|Pferd
donkey|Esel
pig|Schwein
chicken|Huhn
duck|Ente
swan|Schwan
seagull|Möwe
pigeon|Taube
stork|Storch
camel|Kamel
llama|Lama
elephant|Elefant
monkey|Affe
kangaroo|Känguru
deer|Reh
animal crossing the road|Tier überquert die Straße
bird's nest|Vogelnest
beehive|Bienenstock
palm tree|Palme
cactus|Kaktus
sunflower|Sonnenblume
cherry blossom|Kirschblüte
fallen tree|umgestürzter Baum
dead tree|abgestorbener Baum
lonely tree|einsamer Baum
bamboo|Bambus
vineyard|Weinberg
corn field|Maisfeld
rice field|Reisfeld
hay bale|Heuballen
scarecrow|Vogelscheuche
mushroom|Pilz
hedge cut into a shape|Formschnitt-Hecke
beach|Strand
desert|Wüste
volcano|Vulkan
waterfall|Wasserfall
glacier|Gletscher
snow|Schnee
snowman|Schneemann
cave|Höhle
cliff|Klippe
island|Insel
lake|See
frozen lake|zugefrorener See
river|Fluss
rainbow|Regenbogen
sunset|Sonnenuntergang
fog|Nebel
puddle|Pfütze
flooded road|überflutete Straße
dirt road|Feldweg
road that ends|Straße, die endet
campfire|Lagerfeuer
smoke|Rauch
tent|Zelt
hammock|Hängematte
parasol|Sonnenschirm
person with an umbrella|Person mit Regenschirm
person waving|winkende Person
person showing the middle finger|Person zeigt den Mittelfinger
person sleeping|schlafende Person
person eating|essende Person
person taking a photo|Person, die fotografiert
person on a ladder|Person auf einer Leiter
person carrying something on the head|Person trägt etwas auf dem Kopf
person in uniform|Person in Uniform
person in a costume|Person im Kostüm
person fishing|Person beim Angeln
person playing an instrument|Person spielt ein Instrument
person jogging|joggende Person
person without a shirt|Person ohne T-Shirt
person with a hat|Person mit Hut
person working in a field|Person bei der Feldarbeit
kids playing football|Kinder spielen Fußball
group photo|Gruppenfoto
wedding|Hochzeit
queue of people|Menschenschlange
street musician|Straßenmusiker
construction worker|Bauarbeiter
police officer|Polizist
twins|Zwillinge
stroller|Kinderwagen
suitcase|Koffer
Street View car reflection|Spiegelung des Street-View-Autos
Street View glitch|Street-View-Bildfehler
christmas decoration|Weihnachtsdeko
halloween decoration|Halloweendeko
garden gnome|Gartenzwerg
dinosaur|Dinosaurier
giant fruit|riesige Frucht
giant animal figure|riesige Tierfigur
santa claus|Weihnachtsmann
cross on a mountain|Gipfelkreuz
heart shape|Herzform
smiley face|Smiley
number 42|Zahl 42
chess board|Schachbrett
piano|Klavier
barrel|Fass
anchor|Anker
wheelbarrow|Schubkarre
tyre swing|Reifenschaukel
stack of tyres|Reifenstapel
pile of wood|Holzstapel
broken fence|kaputter Zaun
barbed wire|Stacheldraht
border crossing|Grenzübergang
toll booth|Mautstation
airport|Flughafen
harbor|Hafen
container ship|Containerschiff
oil pump|Ölpumpe
quarry|Steinbruch
factory chimney|Fabrikschornstein
prison|Gefängnis
embassy|Botschaft
observatory|Sternwarte
greek columns|griechische Säulen
ancient ruins|antike Ruinen
`;

const WORDS: Text[] = LIST.trim()
  .split("\n")
  .map((line) => {
    const [en = "", de = en] = line.split("|");
    return { en, de };
  });

export const newWord = (word: Text): Word => ({ id: randomBytes(6).toString("base64url"), word });

/** Picks words that are not in the list yet. Returns fewer if there are not enough. */
export function randomWords(count: number, exclude: Word[] = []): Word[] {
  const pool = WORDS.filter((text) => !exclude.some(({ word }) => word === text));
  const picked: Word[] = [];
  while (picked.length < count && pool.length) {
    picked.push(...pool.splice(randomInt(pool.length), 1).map(newWord));
  }
  return picked;
}
