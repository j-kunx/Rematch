export type Word = { en: string; de: string };

// One word per line: English|German
const LIST = `
dog|Hund
cat|Katze
horse|Pferd
cow|Kuh
pig|Schwein
sheep|Schaf
goat|Ziege
donkey|Esel
chicken|Huhn
rooster|Hahn
chick|Küken
duck|Ente
goose|Gans
swan|Schwan
turkey|Truthahn
rabbit|Hase
guinea pig|Meerschweinchen
hamster|Hamster
mouse|Maus
rat|Ratte
squirrel|Eichhörnchen
hedgehog|Igel
fox|Fuchs
wolf|Wolf
bear|Bär
polar bear|Eisbär
panda|Panda
koala|Koala
kangaroo|Känguru
sloth|Faultier
raccoon|Waschbär
skunk|Stinktier
badger|Dachs
beaver|Biber
otter|Otter
mole|Maulwurf
bat|Fledermaus
deer|Hirsch
moose|Elch
reindeer|Rentier
wild boar|Wildschwein
lion|Löwe
tiger|Tiger
leopard|Leopard
cheetah|Gepard
hyena|Hyäne
elephant|Elefant
giraffe|Giraffe
zebra|Zebra
rhino|Nashorn
hippo|Nilpferd
camel|Kamel
llama|Lama
monkey|Affe
gorilla|Gorilla
crocodile|Krokodil
lizard|Eidechse
chameleon|Chamäleon
snake|Schlange
cobra|Kobra
turtle|Schildkröte
frog|Frosch
tadpole|Kaulquappe
salamander|Salamander
fish|Fisch
goldfish|Goldfisch
clownfish|Clownfisch
pufferfish|Kugelfisch
swordfish|Schwertfisch
shark|Hai
hammerhead shark|Hammerhai
whale|Wal
dolphin|Delfin
orca|Orca
seal|Robbe
walrus|Walross
penguin|Pinguin
octopus|Krake
squid|Tintenfisch
jellyfish|Qualle
starfish|Seestern
seahorse|Seepferdchen
sea urchin|Seeigel
crab|Krabbe
lobster|Hummer
shrimp|Garnele
clam|Muschel
snail|Schnecke
stingray|Rochen
eel|Aal
piranha|Piranha
eagle|Adler
owl|Eule
parrot|Papagei
pigeon|Taube
crow|Krähe
seagull|Möwe
stork|Storch
flamingo|Flamingo
pelican|Pelikan
peacock|Pfau
ostrich|Strauß
woodpecker|Specht
hummingbird|Kolibri
toucan|Tukan
vulture|Geier
sparrow|Spatz
bee|Biene
wasp|Wespe
bumblebee|Hummel
fly|Fliege
mosquito|Mücke
butterfly|Schmetterling
caterpillar|Raupe
ladybug|Marienkäfer
beetle|Käfer
ant|Ameise
spider|Spinne
scorpion|Skorpion
dragonfly|Libelle
grasshopper|Heuschrecke
centipede|Tausendfüßler
worm|Wurm
tick|Zecke
flea|Floh
firefly|Glühwürmchen
moth|Motte
poodle|Pudel
dachshund|Dackel
bulldog|Bulldogge
dalmatian|Dalmatiner
puppy|Welpe
pony|Pony
bull|Stier
platypus|Schnabeltier
armadillo|Gürteltier
porcupine|Stachelschwein
anteater|Ameisenbär
meerkat|Erdmännchen
lynx|Luchs
buffalo|Büffel
mammoth|Mammut
dinosaur|Dinosaurier
dodo|Dodo
nest|Nest
cobweb|Spinnennetz
beehive|Bienenstock
anthill|Ameisenhaufen
dog kennel|Hundehütte
aquarium|Aquarium
birdcage|Vogelkäfig
paw|Pfote
feather|Feder
antlers|Geweih
tail|Schwanz
beak|Schnabel
wing|Flügel
mane|Mähne
hoof|Huf
claw|Kralle
trunk|Rüssel
fin|Flosse
udder|Euter
apple|Apfel
pear|Birne
banana|Banane
orange|Orange
lemon|Zitrone
strawberry|Erdbeere
raspberry|Himbeere
blueberry|Blaubeere
cherry|Kirsche
grapes|Weintrauben
pineapple|Ananas
coconut|Kokosnuss
melon|Melone
kiwi|Kiwi
mango|Mango
peach|Pfirsich
plum|Pflaume
avocado|Avocado
pomegranate|Granatapfel
fig|Feige
date|Dattel
tomato|Tomate
cucumber|Gurke
carrot|Karotte
potato|Kartoffel
onion|Zwiebel
garlic|Knoblauch
bell pepper|Paprika
chili|Chili
broccoli|Brokkoli
cauliflower|Blumenkohl
cabbage|Kohl
lettuce|Kopfsalat
spinach|Spinat
pumpkin|Kürbis
eggplant|Aubergine
zucchini|Zucchini
corn|Mais
peas|Erbsen
beans|Bohnen
asparagus|Spargel
radish|Radieschen
beetroot|Rote Bete
celery|Sellerie
leek|Lauch
olive|Olive
ginger|Ingwer
mushroom|Pilz
walnut|Walnuss
peanut|Erdnuss
hazelnut|Haselnuss
bread|Brot
bread roll|Brötchen
toast|Toast
baguette|Baguette
pretzel|Brezel
croissant|Croissant
bagel|Bagel
butter|Butter
cheese|Käse
egg|Ei
fried egg|Spiegelei
scrambled eggs|Rührei
bacon|Speck
ham|Schinken
sausage|Wurst
currywurst|Currywurst
steak|Steak
schnitzel|Schnitzel
meatball|Frikadelle
chicken leg|Hähnchenkeule
hamburger|Hamburger
hot dog|Hotdog
fries|Pommes
pizza|Pizza
kebab|Döner
taco|Taco
burrito|Burrito
sandwich|Sandwich
sushi|Sushi
noodles|Nudeln
spaghetti|Spaghetti
lasagna|Lasagne
ravioli|Ravioli
rice|Reis
soup|Suppe
salad|Salat
raclette|Raclette
cheese fondue|Käsefondue
fish sticks|Fischstäbchen
mashed potatoes|Kartoffelbrei
dumpling|Knödel
ketchup|Ketchup
mustard|Senf
mayonnaise|Mayonnaise
salt|Salz
pepper|Pfeffer
sugar|Zucker
flour|Mehl
honey|Honig
jam|Marmelade
cereal|Müsli
yogurt|Joghurt
pancake|Pfannkuchen
waffle|Waffel
cake|Kuchen
birthday cake|Geburtstagstorte
cupcake|Cupcake
donut|Donut
cookie|Keks
gingerbread man|Lebkuchenmann
muffin|Muffin
apple pie|Apfelkuchen
strudel|Strudel
macaron|Macaron
brownie|Brownie
chocolate|Schokolade
candy|Bonbon
lollipop|Lutscher
chewing gum|Kaugummi
gummy bear|Gummibärchen
licorice|Lakritz
marshmallow|Marshmallow
cotton candy|Zuckerwatte
ice cream|Eis
popcorn|Popcorn
potato chips|Chips
pudding|Pudding
whipped cream|Schlagsahne
water|Wasser
milk|Milch
coffee|Kaffee
tea|Tee
juice|Saft
lemonade|Limonade
hot chocolate|Heiße Schokolade
milkshake|Milchshake
smoothie|Smoothie
beer|Bier
wine|Wein
champagne|Sekt
cocktail|Cocktail
mulled wine|Glühwein
energy drink|Energydrink
picnic|Picknick
barbecue|Grillen
breakfast|Frühstück
lunch box|Brotdose
menu|Speisekarte
leftovers|Essensreste
vegan|Veganer
table|Tisch
chair|Stuhl
armchair|Sessel
sofa|Sofa
bed|Bett
bunk bed|Hochbett
crib|Kinderbett
mattress|Matratze
pillow|Kissen
blanket|Decke
wardrobe|Kleiderschrank
shelf|Regal
drawer|Schublade
desk|Schreibtisch
stool|Hocker
bench|Bank
rocking chair|Schaukelstuhl
beanbag|Sitzsack
hammock|Hängematte
carpet|Teppich
curtain|Vorhang
mirror|Spiegel
lamp|Lampe
light bulb|Glühbirne
chandelier|Kronleuchter
candle|Kerze
flashlight|Taschenlampe
lantern|Laterne
lava lamp|Lavalampe
clock|Uhr
alarm clock|Wecker
cuckoo clock|Kuckucksuhr
hourglass|Sanduhr
sundial|Sonnenuhr
stopwatch|Stoppuhr
calendar|Kalender
door|Tür
doorbell|Türklingel
door handle|Türklinke
window|Fenster
key|Schlüssel
padlock|Vorhängeschloss
keyhole|Schlüsselloch
stairs|Treppe
escalator|Rolltreppe
elevator|Aufzug
balcony|Balkon
roof|Dach
chimney|Schornstein
fireplace|Kamin
attic|Dachboden
basement|Keller
garage|Garage
kitchen|Küche
bathroom|Badezimmer
bedroom|Schlafzimmer
living room|Wohnzimmer
fridge|Kühlschrank
oven|Backofen
stove|Herd
microwave|Mikrowelle
toaster|Toaster
kettle|Wasserkocher
coffee machine|Kaffeemaschine
teapot|Teekanne
blender|Mixer
dishwasher|Spülmaschine
washing machine|Waschmaschine
tumble dryer|Wäschetrockner
clothesline|Wäscheleine
clothespin|Wäscheklammer
laundry|Wäsche
iron|Bügeleisen
ironing board|Bügelbrett
vacuum cleaner|Staubsauger
broom|Besen
mop|Wischmopp
dustpan|Kehrschaufel
bucket|Eimer
sponge|Schwamm
trash can|Mülleimer
pot|Topf
frying pan|Pfanne
knife|Messer
fork|Gabel
spoon|Löffel
chopsticks|Essstäbchen
plate|Teller
bowl|Schüssel
cup|Tasse
glass|Glas
bottle|Flasche
baby bottle|Babyflasche
thermos|Thermoskanne
straw|Strohhalm
bottle opener|Flaschenöffner
corkscrew|Korkenzieher
can opener|Dosenöffner
can|Dose
whisk|Schneebesen
rolling pin|Nudelholz
cutting board|Schneidebrett
grater|Reibe
sieve|Sieb
ladle|Schöpflöffel
apron|Schürze
napkin|Serviette
tablecloth|Tischdecke
kitchen scale|Küchenwaage
garlic press|Knoblauchpresse
nutcracker|Nussknacker
toothpick|Zahnstocher
toilet|Toilette
toilet paper|Klopapier
toilet brush|Klobürste
plunger|Pümpel
sink|Waschbecken
faucet|Wasserhahn
bathtub|Badewanne
shower|Dusche
soap|Seife
shampoo|Shampoo
towel|Handtuch
bathrobe|Bademantel
toothbrush|Zahnbürste
toothpaste|Zahnpasta
dental floss|Zahnseide
hairdryer|Föhn
hairbrush|Haarbürste
comb|Kamm
razor|Rasierer
perfume|Parfüm
lipstick|Lippenstift
nail polish|Nagellack
nail file|Nagelfeile
tweezers|Pinzette
cotton swab|Wattestäbchen
rubber duck|Gummiente
hot water bottle|Wärmflasche
diaper|Windel
pacifier|Schnuller
stroller|Kinderwagen
umbrella|Regenschirm
vase|Vase
picture frame|Bilderrahmen
flower pot|Blumentopf
piggy bank|Sparschwein
safe|Tresor
basket|Korb
suitcase|Koffer
backpack|Rucksack
handbag|Handtasche
wallet|Geldbeutel
shopping bag|Einkaufstüte
shopping cart|Einkaufswagen
coin|Münze
banknote|Geldschein
credit card|Kreditkarte
receipt|Kassenbon
price tag|Preisschild
barcode|Strichcode
cash register|Kasse
gift|Geschenk
bow|Schleife
balloon|Luftballon
confetti|Konfetti
postcard|Postkarte
letter|Brief
envelope|Briefumschlag
stamp|Briefmarke
mailbox|Briefkasten
parcel|Paket
newspaper|Zeitung
magazine|Zeitschrift
book|Buch
comic|Comic
dictionary|Wörterbuch
diary|Tagebuch
bookmark|Lesezeichen
pencil|Bleistift
ballpoint pen|Kugelschreiber
fountain pen|Füller
highlighter|Textmarker
chalk|Kreide
blackboard|Tafel
eraser|Radiergummi
pencil sharpener|Anspitzer
ruler|Lineal
compass|Kompass
scissors|Schere
glue|Kleber
adhesive tape|Klebeband
paper clip|Büroklammer
stapler|Tacker
thumbtack|Reißzwecke
hole punch|Locher
notebook|Notizbuch
paper plane|Papierflieger
pencil case|Federmäppchen
school bag|Schulranzen
calculator|Taschenrechner
globe|Globus
map|Landkarte
paintbrush|Pinsel
easel|Staffelei
watercolors|Wasserfarben
crayon|Wachsmalstift
magnifying glass|Lupe
microscope|Mikroskop
telescope|Teleskop
binoculars|Fernglas
glasses|Brille
sunglasses|Sonnenbrille
contact lens|Kontaktlinse
camera|Kamera
tripod|Stativ
television|Fernseher
remote control|Fernbedienung
radio|Radio
record player|Plattenspieler
vinyl record|Schallplatte
cassette|Kassette
loudspeaker|Lautsprecher
headphones|Kopfhörer
microphone|Mikrofon
megaphone|Megafon
smartphone|Smartphone
telephone|Telefon
phone booth|Telefonzelle
charging cable|Ladekabel
power outlet|Steckdose
plug|Stecker
light switch|Lichtschalter
battery|Batterie
computer|Computer
laptop|Laptop
keyboard|Tastatur
monitor|Bildschirm
computer mouse|Computermaus
printer|Drucker
typewriter|Schreibmaschine
USB stick|USB-Stick
floppy disk|Diskette
router|Router
webcam|Webcam
game controller|Gamecontroller
game console|Spielkonsole
joystick|Joystick
virtual reality|Virtuelle Realität
robot|Roboter
drone|Drohne
fan|Ventilator
air conditioner|Klimaanlage
radiator|Heizung
thermometer|Thermometer
bathroom scale|Personenwaage
lighter|Feuerzeug
match|Streichholz
ashtray|Aschenbecher
cigarette|Zigarette
pipe|Pfeife
fire extinguisher|Feuerlöscher
smoke detector|Rauchmelder
surveillance camera|Überwachungskamera
hammer|Hammer
nail|Nagel
screw|Schraube
screwdriver|Schraubenzieher
wrench|Schraubenschlüssel
pliers|Zange
saw|Säge
chainsaw|Kettensäge
drill|Bohrmaschine
axe|Axt
shovel|Schaufel
rake|Rechen
pitchfork|Mistgabel
pickaxe|Spitzhacke
wheelbarrow|Schubkarre
lawnmower|Rasenmäher
watering can|Gießkanne
garden hose|Gartenschlauch
ladder|Leiter
toolbox|Werkzeugkasten
tape measure|Maßband
spirit level|Wasserwaage
paint roller|Farbrolle
sandpaper|Schleifpapier
rope|Seil
chain|Kette
knot|Knoten
hook|Haken
magnet|Magnet
gear|Zahnrad
spring|Sprungfeder
needle|Nadel
thread|Faden
sewing machine|Nähmaschine
safety pin|Sicherheitsnadel
ball of wool|Wollknäuel
pocket knife|Taschenmesser
crowbar|Brecheisen
anvil|Amboss
scythe|Sense
scarecrow|Vogelscheuche
garden gnome|Gartenzwerg
birdhouse|Vogelhaus
mousetrap|Mausefalle
fly swatter|Fliegenklatsche
fence|Zaun
gate|Tor
brick|Ziegelstein
concrete mixer|Betonmischer
teddy bear|Teddybär
doll|Puppe
dollhouse|Puppenhaus
rocking horse|Schaukelpferd
building blocks|Bauklötze
puzzle|Puzzle
dice|Würfel
playing cards|Spielkarten
chess|Schach
dominoes|Domino
marble|Murmel
yo-yo|Jo-Jo
spinning top|Kreisel
kite|Drachen
water pistol|Wasserpistole
slingshot|Steinschleuder
puppet|Handpuppe
jack-in-the-box|Springteufel
Rubik's Cube|Zauberwürfel
bubble wrap|Luftpolsterfolie
soap bubbles|Seifenblasen
swing|Schaukel
slide|Rutsche
seesaw|Wippe
sandbox|Sandkasten
trampoline|Trampolin
bouncy castle|Hüpfburg
hopscotch|Himmel und Hölle
hide and seek|Verstecken
tic-tac-toe|Tic-Tac-Toe
bingo|Bingo
slot machine|Spielautomat
roulette|Roulette
T-shirt|T-Shirt
shirt|Hemd
sweater|Pullover
hoodie|Kapuzenpullover
jacket|Jacke
coat|Mantel
raincoat|Regenjacke
vest|Weste
trousers|Hose
jeans|Jeans
shorts|Shorts
skirt|Rock
dress|Kleid
wedding dress|Brautkleid
suit|Anzug
tie|Krawatte
belt|Gürtel
suspenders|Hosenträger
socks|Socken
underpants|Unterhose
pajamas|Schlafanzug
swimming trunks|Badehose
bikini|Bikini
dungarees|Latzhose
lederhosen|Lederhose
dirndl|Dirndl
kimono|Kimono
kilt|Schottenrock
poncho|Poncho
shoe|Schuh
shoelace|Schnürsenkel
boots|Stiefel
rubber boots|Gummistiefel
high heels|Stöckelschuhe
flip-flops|Flip-Flops
sandals|Sandalen
slippers|Hausschuhe
sneakers|Turnschuhe
hat|Hut
beanie|Mütze
baseball cap|Baseballkappe
top hat|Zylinder
sombrero|Sombrero
cowboy hat|Cowboyhut
turban|Turban
helmet|Helm
crown|Krone
wig|Perücke
scarf|Schal
gloves|Handschuhe
mittens|Fäustlinge
necklace|Halskette
earring|Ohrring
bracelet|Armband
ring|Ring
wristwatch|Armbanduhr
brooch|Brosche
button|Knopf
zipper|Reißverschluss
pocket|Hosentasche
hood|Kapuze
coat hanger|Kleiderbügel
mask|Maske
eye patch|Augenklappe
walking stick|Gehstock
head|Kopf
face|Gesicht
hair|Haare
forehead|Stirn
eye|Auge
eyebrow|Augenbraue
eyelashes|Wimpern
nose|Nase
ear|Ohr
mouth|Mund
lips|Lippen
tongue|Zunge
tooth|Zahn
wisdom tooth|Weisheitszahn
chin|Kinn
cheek|Wange
beard|Bart
moustache|Schnurrbart
neck|Hals
shoulder|Schulter
arm|Arm
elbow|Ellenbogen
hand|Hand
finger|Finger
thumb|Daumen
fist|Faust
fingernail|Fingernagel
fingerprint|Fingerabdruck
belly|Bauch
belly button|Bauchnabel
back|Rücken
leg|Bein
knee|Knie
foot|Fuß
toe|Zeh
heel|Ferse
heart|Herz
brain|Gehirn
lungs|Lunge
stomach|Magen
skeleton|Skelett
skull|Totenkopf
spine|Wirbelsäule
rib|Rippe
muscle|Muskel
six-pack|Sixpack
freckles|Sommersprossen
wrinkles|Falten
dimples|Grübchen
scar|Narbe
tattoo|Tattoo
piercing|Piercing
bald head|Glatze
ponytail|Pferdeschwanz
braid|Zopf
curls|Locken
mohawk|Irokesenschnitt
afro|Afro
mullet|Vokuhila
dreadlocks|Dreadlocks
double chin|Doppelkinn
dark circles|Augenringe
pimple|Pickel
sweat|Schweiß
tear|Träne
snot|Rotz
burp|Rülpser
fart|Furz
footprint|Fußabdruck
shadow|Schatten
doctor|Arzt
nurse|Krankenschwester
dentist|Zahnarzt
surgeon|Chirurg
vet|Tierarzt
pharmacist|Apotheker
police officer|Polizist
firefighter|Feuerwehrmann
soldier|Soldat
judge|Richter
lawyer|Anwalt
detective|Detektiv
spy|Spion
burglar|Einbrecher
pickpocket|Taschendieb
prisoner|Häftling
teacher|Lehrer
student|Schüler
professor|Professor
scientist|Wissenschaftler
astronaut|Astronaut
pilot|Pilot
flight attendant|Flugbegleiterin
captain|Kapitän
sailor|Matrose
diver|Taucher
lifeguard|Bademeister
fisherman|Angler
farmer|Bauer
gardener|Gärtner
hunter|Jäger
lumberjack|Holzfäller
carpenter|Tischler
electrician|Elektriker
plumber|Klempner
painter|Maler
bricklayer|Maurer
mechanic|Mechaniker
blacksmith|Schmied
miner|Bergmann
chimney sweep|Schornsteinfeger
baker|Bäcker
butcher|Metzger
cook|Koch
waiter|Kellner
barista|Barista
barkeeper|Barkeeper
hairdresser|Friseur
tailor|Schneider
model|Model
photographer|Fotograf
journalist|Journalist
author|Schriftsteller
actor|Schauspieler
director|Regisseur
singer|Sänger
dancer|Tänzer
ballerina|Ballerina
conductor|Dirigent
clown|Clown
magician|Zauberer
juggler|Jongleur
acrobat|Akrobat
stuntman|Stuntman
bodyguard|Leibwächter
janitor|Hausmeister
cleaner|Putzfrau
mail carrier|Briefträger
taxi driver|Taxifahrer
truck driver|Lkw-Fahrer
programmer|Programmierer
hacker|Hacker
YouTuber|YouTuber
influencer|Influencer
architect|Architekt
construction worker|Bauarbeiter
politician|Politiker
president|Präsident
king|König
queen|Königin
prince|Prinz
princess|Prinzessin
pope|Papst
priest|Pfarrer
nun|Nonne
monk|Mönch
butler|Butler
beekeeper|Imker
shepherd|Hirte
fortune teller|Wahrsagerin
referee|Schiedsrichter
coach|Trainer
salesperson|Verkäufer
pizza delivery|Pizzabote
garbage man|Müllmann
beggar|Bettler
millionaire|Millionär
tourist|Tourist
hitchhiker|Anhalter
baby|Baby
grandma|Oma
grandpa|Opa
twins|Zwillinge
family|Familie
wedding couple|Brautpaar
pregnant|schwanger
teenager|Teenager
hippie|Hippie
punk|Punk
nerd|Nerd
neighbor|Nachbar
babysitter|Babysitter
caveman|Höhlenmensch
house|Haus
skyscraper|Wolkenkratzer
castle|Burg
palace|Schloss
hut|Hütte
tent|Zelt
igloo|Iglu
treehouse|Baumhaus
farm|Bauernhof
barn|Scheune
greenhouse|Gewächshaus
windmill|Windmühle
wind turbine|Windrad
lighthouse|Leuchtturm
tower|Turm
church|Kirche
mosque|Moschee
temple|Tempel
pyramid|Pyramide
school|Schule
classroom|Klassenzimmer
kindergarten|Kindergarten
university|Universität
library|Bibliothek
museum|Museum
theater|Theater
cinema|Kino
circus|Zirkus
zoo|Zoo
hospital|Krankenhaus
pharmacy|Apotheke
police station|Polizeiwache
fire station|Feuerwache
prison|Gefängnis
courtroom|Gerichtssaal
bank vault|Banktresor
post office|Post
supermarket|Supermarkt
shopping mall|Einkaufszentrum
bakery|Bäckerei
restaurant|Restaurant
café|Café
bar|Bar
nightclub|Disco
hotel|Hotel
campsite|Campingplatz
gym|Fitnessstudio
sauna|Sauna
swimming pool|Schwimmbad
stadium|Stadion
playground|Spielplatz
amusement park|Freizeitpark
roller coaster|Achterbahn
Ferris wheel|Riesenrad
carousel|Karussell
haunted house|Geisterhaus
flea market|Flohmarkt
Christmas market|Weihnachtsmarkt
casino|Casino
factory|Fabrik
power plant|Kraftwerk
construction site|Baustelle
gas station|Tankstelle
car wash|Waschanlage
parking lot|Parkplatz
train station|Bahnhof
bus stop|Bushaltestelle
airport|Flughafen
harbor|Hafen
dock|Steg
bridge|Brücke
tunnel|Tunnel
road|Straße
highway|Autobahn
crossroads|Kreuzung
roundabout|Kreisverkehr
crosswalk|Zebrastreifen
traffic light|Ampel
stop sign|Stoppschild
street lamp|Straßenlaterne
sidewalk|Bürgersteig
traffic cone|Verkehrskegel
manhole cover|Gullydeckel
fire hydrant|Hydrant
parking ticket|Strafzettel
speed camera|Blitzer
village|Dorf
city|Stadt
park|Park
fountain|Springbrunnen
well|Brunnen
statue|Statue
cemetery|Friedhof
gravestone|Grabstein
ruin|Ruine
maze|Labyrinth
office|Büro
laboratory|Labor
workshop|Werkstatt
stage|Bühne
dungeon|Kerker
embassy|Botschaft
waiting room|Wartezimmer
submarine|U-Boot
car|Auto
convertible|Cabrio
race car|Rennwagen
limousine|Limousine
taxi|Taxi
police car|Polizeiauto
ambulance|Krankenwagen
fire truck|Feuerwehrauto
garbage truck|Müllwagen
truck|Lastwagen
tow truck|Abschleppwagen
camper van|Wohnmobil
caravan|Wohnwagen
trailer|Anhänger
bus|Bus
tram|Straßenbahn
subway|U-Bahn
train|Zug
steam locomotive|Dampflok
rails|Gleise
bicycle|Fahrrad
tandem|Tandem
unicycle|Einrad
tricycle|Dreirad
scooter|Roller
moped|Moped
motorcycle|Motorrad
quad bike|Quad
tractor|Traktor
excavator|Bagger
bulldozer|Planierraupe
crane|Kran
forklift|Gabelstapler
steamroller|Dampfwalze
combine harvester|Mähdrescher
tank|Panzer
airplane|Flugzeug
helicopter|Hubschrauber
hot-air balloon|Heißluftballon
airship|Zeppelin
glider|Segelflugzeug
paraglider|Gleitschirm
parachute|Fallschirm
rocket|Rakete
satellite|Satellit
space station|Raumstation
UFO|Ufo
boat|Boot
rowboat|Ruderboot
sailboat|Segelboot
yacht|Jacht
cruise ship|Kreuzfahrtschiff
ferry|Fähre
pirate ship|Piratenschiff
raft|Floß
canoe|Kanu
gondola|Gondel
rubber dinghy|Schlauchboot
jet ski|Jetski
cable car|Seilbahn
chairlift|Sessellift
sled|Schlitten
carriage|Kutsche
rickshaw|Rikscha
snowplow|Schneepflug
golf cart|Golfwagen
wheelchair|Rollstuhl
wheel|Rad
tire|Reifen
flat tire|Reifenpanne
steering wheel|Lenkrad
seat belt|Sicherheitsgurt
license plate|Nummernschild
windshield wiper|Scheibenwischer
exhaust pipe|Auspuff
engine|Motor
propeller|Propeller
saddle|Sattel
pedal|Pedal
bicycle bell|Fahrradklingel
training wheels|Stützräder
anchor|Anker
sail|Segel
paddle|Paddel
life jacket|Schwimmweste
lifebuoy|Rettungsring
periscope|Periskop
cockpit|Cockpit
runway|Landebahn
driver's license|Führerschein
passport|Reisepass
ticket|Fahrkarte
tree|Baum
fir tree|Tannenbaum
palm tree|Palme
oak|Eiche
birch|Birke
weeping willow|Trauerweide
bonsai|Bonsai
bush|Busch
hedge|Hecke
leaf|Blatt
branch|Ast
root|Wurzel
tree stump|Baumstumpf
tree trunk|Baumstamm
annual rings|Jahresringe
bark|Rinde
acorn|Eichel
chestnut|Kastanie
pine cone|Tannenzapfen
flower|Blume
bouquet|Blumenstrauß
rose|Rose
tulip|Tulpe
sunflower|Sonnenblume
daisy|Gänseblümchen
dandelion|Löwenzahn
poppy|Mohnblume
lily|Lilie
lavender|Lavendel
orchid|Orchidee
water lily|Seerose
cactus|Kaktus
Venus flytrap|Venusfliegenfalle
four-leaf clover|Kleeblatt
fern|Farn
moss|Moos
ivy|Efeu
nettle|Brennnessel
bamboo|Bambus
reed|Schilf
grass|Gras
hay|Heu
wheat|Weizen
seed|Samen
thorn|Dorn
forest|Wald
jungle|Dschungel
meadow|Wiese
field|Feld
vineyard|Weinberg
garden|Garten
mountain|Berg
hill|Hügel
valley|Tal
canyon|Schlucht
cliff|Klippe
cave|Höhle
volcano|Vulkan
lava|Lava
desert|Wüste
oasis|Oase
sand dune|Sanddüne
beach|Strand
sandcastle|Sandburg
island|Insel
sea|Meer
wave|Welle
coral reef|Korallenriff
seaweed|Algen
river|Fluss
stream|Bach
waterfall|Wasserfall
lake|See
pond|Teich
swamp|Sumpf
glacier|Gletscher
iceberg|Eisberg
geyser|Geysir
stone|Stein
quicksand|Treibsand
mud|Schlamm
puddle|Pfütze
crystal|Kristall
diamond|Diamant
gold bar|Goldbarren
fossil|Fossil
fire|Feuer
campfire|Lagerfeuer
smoke|Rauch
ash|Asche
spark|Funke
sun|Sonne
moon|Mond
crescent moon|Halbmond
star|Stern
shooting star|Sternschnuppe
planet|Planet
Earth|Erde
Mars|Mars
Saturn|Saturn
galaxy|Galaxie
black hole|Schwarzes Loch
solar system|Sonnensystem
solar eclipse|Sonnenfinsternis
comet|Komet
crater|Krater
northern lights|Polarlicht
sunrise|Sonnenaufgang
night|Nacht
sky|Himmel
cloud|Wolke
rain|Regen
raindrop|Regentropfen
rainbow|Regenbogen
thunderstorm|Gewitter
lightning|Blitz
thunder|Donner
hail|Hagel
snow|Schnee
snowflake|Schneeflocke
snowman|Schneemann
snowball fight|Schneeballschlacht
avalanche|Lawine
icicle|Eiszapfen
black ice|Glatteis
fog|Nebel
wind|Wind
storm|Sturm
tornado|Tornado
flood|Hochwasser
drought|Dürre
earthquake|Erdbeben
tsunami|Tsunami
heat wave|Hitzewelle
weather forecast|Wettervorhersage
weather vane|Wetterhahn
springtime|Frühling
summer|Sommer
autumn|Herbst
winter|Winter
soccer|Fußball
basketball|Basketball
volleyball|Volleyball
handball|Handball
tennis|Tennis
table tennis|Tischtennis
badminton|Badminton
baseball|Baseball
American football|American Football
rugby|Rugby
golf|Golf
minigolf|Minigolf
ice hockey|Eishockey
ice skating|Schlittschuhlaufen
figure skating|Eiskunstlauf
curling|Curling
skiing|Skifahren
ski jumping|Skispringen
snowboard|Snowboard
bobsled|Bob
biathlon|Biathlon
swimming|Schwimmen
high diving|Turmspringen
water polo|Wasserball
surfing|Surfen
water skiing|Wasserski
rowing|Rudern
snorkeling|Schnorcheln
skateboard|Skateboard
inline skates|Inlineskates
boxing|Boxen
wrestling|Ringen
karate|Karate
sumo wrestler|Sumoringer
fencing|Fechten
archery|Bogenschießen
darts|Darts
bowling|Bowling
billiards|Billard
table football|Tischkicker
gymnastics|Turnen
high jump|Hochsprung
long jump|Weitsprung
pole vault|Stabhochsprung
javelin|Speer
shot put|Kugelstoßen
hurdles|Hürdenlauf
relay race|Staffellauf
marathon|Marathon
weightlifting|Gewichtheben
dumbbell|Hantel
treadmill|Laufband
push-up|Liegestütz
pull-up|Klimmzug
sit-ups|Sit-ups
handstand|Handstand
cartwheel|Radschlag
somersault|Purzelbaum
splits|Spagat
yoga|Yoga
jump rope|Springseil
hula hoop|Hula-Hoop-Reifen
rock climbing|Klettern
bungee jumping|Bungee-Jumping
skydiving|Fallschirmspringen
horse riding|Reiten
hiking|Wandern
fishing rod|Angel
tug of war|Tauziehen
sack race|Sackhüpfen
arm wrestling|Armdrücken
tightrope walker|Seiltänzer
frisbee|Frisbee
boomerang|Bumerang
trophy|Pokal
medal|Medaille
podium|Siegertreppchen
penalty kick|Elfmeter
red card|Rote Karte
goalkeeper|Torwart
corner flag|Eckfahne
whistle|Trillerpfeife
finish line|Ziellinie
cheerleader|Cheerleader
Olympic rings|Olympische Ringe
stadium wave|La-Ola-Welle
guitar|Gitarre
electric guitar|E-Gitarre
violin|Geige
cello|Cello
harp|Harfe
piano|Klavier
organ|Orgel
accordion|Akkordeon
drums|Schlagzeug
drum|Trommel
triangle|Triangel
tambourine|Tamburin
xylophone|Xylophon
maracas|Rasseln
trumpet|Trompete
trombone|Posaune
tuba|Tuba
saxophone|Saxophon
flute|Flöte
clarinet|Klarinette
harmonica|Mundharmonika
bagpipes|Dudelsack
didgeridoo|Didgeridoo
banjo|Banjo
ukulele|Ukulele
alphorn|Alphorn
bell|Glocke
gong|Gong
music note|Musiknote
treble clef|Notenschlüssel
music box|Spieluhr
jukebox|Jukebox
orchestra|Orchester
band|Band
choir|Chor
concert|Konzert
karaoke|Karaoke
DJ|DJ
disco ball|Discokugel
opera|Oper
air guitar|Luftgitarre
earworm|Ohrwurm
headbanging|Headbanging
lullaby|Schlaflied
rapper|Rapper
to sleep|schlafen
to snore|schnarchen
to dream|träumen
to yawn|gähnen
to eat|essen
to drink|trinken
to cook|kochen
to bake|backen
to laugh|lachen
to cry|weinen
to scream|schreien
to whisper|flüstern
to sing|singen
to dance|tanzen
to run|rennen
to jump|springen
to crawl|krabbeln
to sneak|schleichen
to stumble|stolpern
to fall|fallen
to fly away|wegfliegen
to throw|werfen
to catch|fangen
to push|schieben
to pull|ziehen
to carry|tragen
to dig|graben
to read|lesen
to write|schreiben
to count|zählen
to think|nachdenken
to paint|malen
to clap|klatschen
to wave|winken
to point|zeigen
to kiss|küssen
to hug|umarmen
to tickle|kitzeln
to scratch|kratzen
to sneeze|niesen
to cough|husten
to spit|spucken
to vomit|sich übergeben
to blow|pusten
to chew|kauen
to lick|lecken
to bite|beißen
to smell|riechen
to listen|zuhören
to shave|rasieren
to brush teeth|Zähne putzen
to wash up|abwaschen
to iron|bügeln
to knit|stricken
to sew|nähen
to juggle|jonglieren
to steal|stehlen
to hide|sich verstecken
to wink|zwinkern
to pray|beten
to meditate|meditieren
to melt|schmelzen
to burn|brennen
to explode|explodieren
to freeze|frieren
to float|schweben
to drown|ertrinken
to peel|schälen
to pour|einschenken
to knock|klopfen
to whistle|pfeifen
to propose|Heiratsantrag
to vote|wählen
to milk|melken
to hatch|schlüpfen
to parallel park|einparken
to refuel|tanken
sleepwalking|Schlafwandeln
moonwalk|Moonwalk
high five|High five
handshake|Händedruck
facepalm|Facepalm
thumbs up|Daumen hoch
group hug|Gruppenumarmung
goosebumps|Gänsehaut
hiccups|Schluckauf
sunburn|Sonnenbrand
hangover|Kater
traffic jam|Stau
procrastination|Prokrastination
insomnia|Schlaflosigkeit
nightmare|Albtraum
stage fright|Lampenfieber
lovesickness|Liebeskummer
homesickness|Heimweh
jet lag|Jetlag
midlife crisis|Midlife-Crisis
burnout|Burnout
stress|Stress
boredom|Langeweile
fear|Angst
anger|Wut
love|Liebe
jealousy|Eifersucht
luck|Glück
bad luck|Pech
surprise|Überraschung
embarrassment|Peinlichkeit
idea|Idee
secret|Geheimnis
lie|Lüge
friendship|Freundschaft
peace|Frieden
freedom|Freiheit
justice|Gerechtigkeit
time travel|Zeitreise
déjà vu|Déjà-vu
gravity|Schwerkraft
evolution|Evolution
climate change|Klimawandel
electricity|Strom
power outage|Stromausfall
recycling|Recycling
Monday morning|Montagmorgen
weekend|Wochenende
vacation|Urlaub
overtime|Überstunden
home office|Homeoffice
job interview|Vorstellungsgespräch
lunch break|Mittagspause
pay raise|Gehaltserhöhung
retirement|Rente
taxes|Steuern
bankruptcy|Pleite
inflation|Inflation
lottery|Lotto
homework|Hausaufgaben
exam|Prüfung
cheat sheet|Spickzettel
detention|Nachsitzen
report card|Zeugnis
graduation|Schulabschluss
math|Mathematik
chemistry|Chemie
geography|Erdkunde
first date|Erstes Date
blind date|Blind Date
wedding|Hochzeit
divorce|Scheidung
birthday|Geburtstag
birth|Geburt
funeral|Beerdigung
party|Party
bachelor party|Junggesellenabschied
moving house|Umzug
housework|Hausarbeit
spring cleaning|Frühjahrsputz
queue|Warteschlange
sale|Schlussverkauf
diet|Diät
midnight snack|Mitternachtssnack
food coma|Fresskoma
brain freeze|Hirnfrost
bad breath|Mundgeruch
bad hair day|Bad Hair Day
stinky feet|Stinkefüße
wet dog|Nasser Hund
stepping on Lego|Auf Lego treten
missing sock|Verlorene Socke
banana peel|Bananenschale
belly flop|Bauchklatscher
dad joke|Flachwitz
selfie|Selfie
selfie stick|Selfiestick
meme|Meme
emoji|Emoji
spam|Spam
password|Passwort
computer virus|Computervirus
blue screen|Bluescreen
low battery|Akku leer
wifi|WLAN
hashtag|Hashtag
livestream|Livestream
video call|Videoanruf
podcast|Podcast
QR code|QR-Code
artificial intelligence|Künstliche Intelligenz
online shopping|Onlineshopping
bitcoin|Bitcoin
speech bubble|Sprechblase
question mark|Fragezeichen
exclamation mark|Ausrufezeichen
at sign|Klammeraffe
alphabet|Alphabet
percent sign|Prozentzeichen
arrow|Pfeil
circle|Kreis
square|Quadrat
spiral|Spirale
pulse|Puls
checkmark|Häkchen
flag|Flagge
peace sign|Peace-Zeichen
yin and yang|Yin und Yang
crossword|Kreuzworträtsel
sudoku|Sudoku
crossed fingers|Gekreuzte Finger
optical illusion|Optische Täuschung
mirage|Fata Morgana
domino effect|Dominoeffekt
to-do list|To-do-Liste
echo|Echo
silence|Stille
explosion|Explosion
bomb|Bombe
dynamite|Dynamit
cannon|Kanone
fireworks|Feuerwerk
firecracker|Böller
injection|Spritze
pill|Tablette
adhesive bandage|Pflaster
plaster cast|Gips
crutches|Krücken
stethoscope|Stethoskop
X-ray|Röntgenbild
first aid kit|Verbandskasten
stretcher|Krankentrage
braces|Zahnspange
dentures|Gebiss
hearing aid|Hörgerät
fever|Fieber
cold|Erkältung
headache|Kopfschmerzen
toothache|Zahnschmerzen
stomach ache|Bauchschmerzen
black eye|Blaues Auge
broken leg|Beinbruch
allergy|Allergie
hay fever|Heuschnupfen
chickenpox|Windpocken
diarrhea|Durchfall
lice|Läuse
virus|Virus
vaccination|Impfung
blood donation|Blutspende
bump|Beule
sore muscles|Muskelkater
hypnosis|Hypnose
massage|Massage
acupuncture|Akupunktur
dragon|Drache
unicorn|Einhorn
mermaid|Meerjungfrau
witch|Hexe
wizard hat|Zauberhut
magic wand|Zauberstab
crystal ball|Kristallkugel
magic potion|Zaubertrank
flying carpet|Fliegender Teppich
fairy|Fee
elf|Elfe
dwarf|Zwerg
giant|Riese
troll|Troll
goblin|Kobold
ogre|Oger
ghost|Gespenst
vampire|Vampir
werewolf|Werwolf
zombie|Zombie
mummy|Mumie
monster|Monster
cyclops|Zyklop
centaur|Zentaur
Medusa|Medusa
phoenix|Phönix
griffin|Greif
Minotaur|Minotaurus
Pegasus|Pegasus
genie|Flaschengeist
angel|Engel
devil|Teufel
grim reaper|Sensenmann
hell|Hölle
voodoo doll|Voodoo-Puppe
alien|Außerirdischer
cyborg|Cyborg
superhero|Superheld
supervillain|Superschurke
knight|Ritter
armor|Rüstung
sword|Schwert
shield|Schild
lance|Lanze
crossbow|Armbrust
quiver|Köcher
catapult|Katapult
drawbridge|Zugbrücke
throne|Thron
court jester|Hofnarr
executioner|Henker
pirate|Pirat
treasure chest|Schatztruhe
treasure map|Schatzkarte
hook hand|Hakenhand
bottle message|Flaschenpost
Viking|Wikinger
ninja|Ninja
samurai|Samurai
gladiator|Gladiator
pharaoh|Pharao
cowboy|Cowboy
lasso|Lasso
sheriff|Sheriff
wanted poster|Steckbrief
teepee|Tipi
totem pole|Totempfahl
fairy tale|Märchen
Santa Claus|Weihnachtsmann
Christmas tree|Weihnachtsbaum
advent calendar|Adventskalender
advent wreath|Adventskranz
candy cane|Zuckerstange
mistletoe|Mistelzweig
Christmas bauble|Christbaumkugel
nativity scene|Weihnachtskrippe
Easter bunny|Osterhase
Easter egg|Osterei
tooth fairy|Zahnfee
Halloween|Halloween
trick or treat|Süßes oder Saures
carnival|Karneval
New Year's Eve|Silvester
Valentine's Day|Valentinstag
Mother's Day|Muttertag
Oktoberfest|Oktoberfest
Noah's Ark|Arche Noah
Adam and Eve|Adam und Eva
Trojan horse|Trojanisches Pferd
Cupid|Amor
Zeus|Zeus
Eiffel Tower|Eiffelturm
Statue of Liberty|Freiheitsstatue
Big Ben|Big Ben
Colosseum|Kolosseum
Leaning Tower|Schiefer Turm
Great Wall|Chinesische Mauer
Taj Mahal|Taj Mahal
Stonehenge|Stonehenge
Brandenburg Gate|Brandenburger Tor
Cologne Cathedral|Kölner Dom
Neuschwanstein|Neuschwanstein
Berlin Wall|Berliner Mauer
Golden Gate Bridge|Golden Gate Bridge
Mount Rushmore|Mount Rushmore
Mount Everest|Mount Everest
Matterhorn|Matterhorn
Sydney Opera House|Opernhaus von Sydney
Sphinx|Sphinx
Hollywood|Hollywood
Easter Island|Osterinsel
Niagara Falls|Niagarafälle
Bermuda Triangle|Bermudadreieck
Loch Ness Monster|Nessie
Atlantis|Atlantis
Titanic|Titanic
North Pole|Nordpol
equator|Äquator
Africa|Afrika
Australia|Australien
Italy|Italien
Japan|Japan
Germany|Deutschland
Venice|Venedig
Las Vegas|Las Vegas
White House|Weißes Haus
Mona Lisa|Mona Lisa
Batman|Batman
Superman|Superman
Spider-Man|Spider-Man
Hulk|Hulk
Iron Man|Iron Man
Joker|Joker
Darth Vader|Darth Vader
Yoda|Yoda
lightsaber|Lichtschwert
Harry Potter|Harry Potter
Gandalf|Gandalf
Sherlock Holmes|Sherlock Holmes
James Bond|James Bond
Indiana Jones|Indiana Jones
Robin Hood|Robin Hood
Tarzan|Tarzan
Dracula|Dracula
Frankenstein|Frankenstein
King Kong|King Kong
Godzilla|Godzilla
Shrek|Shrek
Minions|Minions
Mickey Mouse|Micky Maus
Donald Duck|Donald Duck
Winnie the Pooh|Winnie Puuh
Bambi|Bambi
Nemo|Nemo
Pinocchio|Pinocchio
Peter Pan|Peter Pan
Cinderella|Aschenputtel
Snow White|Schneewittchen
Rapunzel|Rapunzel
Sleeping Beauty|Dornröschen
Red Riding Hood|Rotkäppchen
Frog Prince|Froschkönig
Puss in Boots|Gestiefelter Kater
Aladdin|Aladdin
SpongeBob|SpongeBob
Homer Simpson|Homer Simpson
Garfield|Garfield
Snoopy|Snoopy
Hello Kitty|Hello Kitty
Scooby-Doo|Scooby-Doo
Smurf|Schlumpf
Asterix|Asterix
Pikachu|Pikachu
Super Mario|Super Mario
Sonic|Sonic
Pac-Man|Pac-Man
Tetris|Tetris
Minecraft|Minecraft
Barbie|Barbie
Lego|Lego
Monopoly|Monopoly
Playmobil|Playmobil
Jenga|Jenga
Charlie Chaplin|Charlie Chaplin
Albert Einstein|Albert Einstein
Cleopatra|Kleopatra
Napoleon|Napoleon
McDonald's|McDonald's
Starbucks|Starbucks
Coca-Cola|Coca-Cola
Nutella|Nutella
IKEA|IKEA
Google|Google
YouTube|YouTube
WhatsApp|WhatsApp
Netflix|Netflix
Nike|Nike
Adidas|Adidas
Ferrari|Ferrari
Mercedes|Mercedes
PlayStation|PlayStation
`;

export const WORDS: Word[] = LIST.trim()
  .split("\n")
  .map((line) => {
    const [en = "", de = en] = line.split("|");
    return { en, de };
  });
