import type { Language } from "../geobingo/words.ts";

// Everyday nouns that lead in several directions, written for this game. The lists are not translations
// of each other: the best words have two meanings, and those differ between the languages.
const list = (text: string): readonly string[] => text.trim().split(/\s*[\n,]\s*/);

export const WORDS: Record<Language, readonly string[]> = {
  en: list(`
    Anchor, Ankle, Apron, Arch, Arrow, Attic, Avalanche, Axe, Backpack, Badge, Bagel, Bait, Bakery, Balcony, Balloon
    Bandage, Banjo, Barbecue, Barn, Barrel, Basement, Basket, Bat, Bathtub, Battery, Bay, Beam, Bean, Beard, Beetle
    Bench, Bicycle, Bill, Biscuit, Blanket, Blender, Blizzard, Block, Blossom, Bonfire, Bookmark, Boot, Border, Bow
    Bowl, Bracelet, Brain, Branch, Brick, Broom, Bruise, Brush, Bubble, Bucket, Buffet, Bulb, Bully, Bumper, Bunk
    Burger, Butcher, Butter, Cabin, Cactus, Calendar, Camel, Camera, Campfire, Canal, Candle, Cannon, Canoe, Cape
    Caravan, Cardboard, Cargo, Carnival, Carpet, Carrot, Cart, Cartoon, Cave, Ceiling, Cereal, Chain, Chalk, Champion
    Channel, Charger, Cheese, Cherry, Chess, Chimney, Chin, Choir, Circuit, Cliff, Clock, Cloud, Clown, Coach, Coast
    Cocktail, Coconut, Coffee, Coin, Column, Comb, Comet, Compass, Concert, Cone, Copper, Cork, Corn, Corner, Cotton
    Couch, Counter, Cousin, Crab, Cradle, Crane, Crater, Cream, Cricket, Crocodile, Crow, Crowd, Crumb, Crust, Crystal
    Cucumber, Cupboard, Current, Curry, Curtain, Cushion, Dentist, Deposit, Desert, Dessert, Diary, Dice, Dinosaur
    Diploma, Dolphin, Donkey, Dough, Dragon, Drain, Drawer, Dream, Drill, Drum, Duck, Dust, Eagle, Earthquake, Echo
    Elbow, Elevator, Engine, Envelope, Eraser, Exam, Factory, Feather, Fence, Ferry, Festival, Fiddle, Film, Fingerprint
    Flag, Flame, Flash, Flea, Flood, Flour, Flute, Fog, Folder, Forehead, Fork, Fountain, Fox, Frame, Freckle, Freezer
    Frog, Frost, Fudge, Funeral, Fur, Furnace, Garage, Garlic, Ghost, Ginger, Giraffe, Glacier, Glue, Goal, Goat
    Goose, Gossip, Grandma, Grape, Gravity, Gravy, Guitar, Gum, Hail, Hammer, Hammock, Harbour, Harp, Hedgehog
    Heel, Helmet, Hiccup, Hinge, Hive, Hoodie, Hose, Hurricane, Iceberg, Icing, Igloo, Ink, Iron, Island, Ivy, Jacket
    Jam, Jar, Jaw, Jelly, Jewel, Joke, Journal, Judge, Juice, Jungle, Kayak, Ketchup, Kettle, Kidney, Kite, Knee, Knot
    Label, Ladder, Lake, Lantern, Laundry, Lava, Lawn, Leaf, Leak, Leather, Lemon, Lens, Letter, Library, Lighthouse
    Lightning, Lizard, Lobster, Lock, Log, Lottery, Lung, Magnet, Mane, Map, Marathon, Marble, Market, Mask, Mast
    Mattress, Maze, Meadow, Medal, Melon, Mermaid, Microphone, Mirror, Mosquito, Motorway, Mould, Mountain, Moustache
    Mud, Muffin, Mushroom, Mustard, Napkin, Neck, Necklace, Needle, Neighbour, Nephew, Noodle, Nut, Oak, Oar, Oasis
    Onion, Orbit, Orchard, Oven, Owl, Oyster, Paddle, Pancake, Panda, Parachute, Parade, Parrot, Passport, Patch, Peach
    Peak, Peanut, Pear, Pebble, Pedal, Pencil, Pepper, Perfume, Pet, Picnic, Pier, Pigeon, Pillow, Pinch, Pine, Pipe
    Pirate, Pizza, Plaster, Plug, Plum, Pocket, Poem, Police, Pond, Porridge, Postcard, Potato, Pottery, Powder, Prawn
    Pudding, Puddle, Pump, Pumpkin, Puppet, Puzzle, Pyjamas, Quilt, Rabbit, Raccoon, Racket, Radiator, Raft, Rainbow
    Ramp, Razor, Receipt, Recipe, Referee, Reindeer, Ribbon, Rice, Riddle, River, Roof, Root, Rope, Rubber, Rug, Ruler
    Rust, Saddle, Sail, Salad, Salt, Sandwich, Sauna, Sausage, Scale, Scar, Scarf, Scissors, Scooter, Screw, Seal
    Season, Seed, Shadow, Shed, Shell, Shelf, Shower, Shrimp, Siren, Skateboard, Skeleton, Sketch, Sleeve, Slide
    Slipper, Sloth, Smoke, Snail, Sneeze, Snore, Soap, Socket, Soup, Spider, Splinter, Sponge, Spoon, Squirrel, Stable
    Stain, Stairs, Stamp, Statue, Steam, Stew, Sticker, Stilts, Storm, Straw, Stripe, Submarine, Suitcase, Sunburn
    Swamp, Swan, Sweater, Swing, Syrup, Tail, Tank, Tattoo, Taxi, Teapot, Tent, Thread, Throat, Thumb, Thunder
    Tide, Tile, Toast, Toilet, Tongue, Toothbrush, Torch, Tortoise, Towel, Tractor, Traffic, Trailer, Trampoline
    Trap, Tray, Treasure, Trophy, Trousers, Trumpet, Tulip, Tunnel, Turkey, Twig, Twin, Tyre, Umbrella, Uncle, Vacuum
    Valley, Vase, Vault, Veil, Vet, Village, Violin, Volcano, Waffle, Waist, Wallet, Walnut, Wardrobe, Waterfall, Wax
    Wedding, Weed, Wheelchair, Whisker, Whistle, Wig, Windmill, Wing, Wizard, Wolf, Wool, Wrinkle, Yacht, Yoga
    Zebra, Zip`),
  de: list(`
    Abend, Absatz, Abzug, Acker, Adler, Ampel, Angel, Anker, Anlage, Anzug, Apotheke, Armband, Arzt, Aufzug, Auflauf
    Ausflug, Auster, Axt, Bach, Backofen, Bagger, Bahnhof, Balkon, Ballast, Banane, Band, Bank, Bär, Bart, Batterie
    Bauch, Bauer, Baum, Becken, Beere, Beet, Bergwerk, Besen, Besteck, Bett, Biene, Bier, Bikini, Birne, Blase, Blatt
    Blech, Blitz, Block, Boden, Bogen, Bohne, Bohrer, Boje, Braten, Brause, Brei, Bremse, Brett, Brezel, Brief, Brille
    Brötchen, Bruch, Brücke, Bruder, Brunnen, Buche, Bühne, Bürste, Bus, Busch, Butter, Chor, Clown, Dachs, Dampf
    Darm, Deckel, Diamant, Dichtung, Dom, Donner, Dose, Drachen, Draht, Dreieck, Drossel, Druck, Dübel, Dünger, Dusche
    Ecke, Efeu, Eimer, Eis, Eiter, Elch, Ente, Erbse, Erdbeere, Erkältung, Esel, Essig, Eule, Fabrik, Fackel, Faden
    Fahne, Fahrrad, Falle, Falte, Familie, Farbe, Fass, Feder, Feige, Feile, Feld, Fell, Fenster, Ferien, Fessel, Feuer
    Fieber, Finger, Flamme, Flasche, Fliege, Fliese, Floh, Floß, Flöte, Flügel, Flur, Föhn, Forelle, Friseur, Frosch
    Frost, Frühstück, Funke, Futter, Gabel, Gang, Gans, Garage, Gardine, Garten, Gasse, Geist, Geige, Gericht, Geschirr
    Gewitter, Gift, Gipfel, Gips, Giraffe, Gitarre, Gitter, Glatze, Gletscher, Glocke, Glück, Gold, Grill, Grippe
    Gürtel, Gurke, Gutschein, Haken, Hafen, Hagel, Hahn, Hals, Hammer, Hamster, Handschuh, Handtuch, Hantel, Harfe
    Harz, Haube, Haufen, Haut, Hecht, Hecke, Hefe, Heft, Heizung, Helm, Hemd, Herbst, Herd, Hering, Heu, Hexe, Himmel
    Hirsch, Hochzeit, Höhle, Honig, Hose, Hügel, Huhn, Hummel, Hummer, Hupe, Husten, Igel, Imbiss, Insel, Jacke, Jahrmarkt
    Kabel, Käfer, Kaffee, Käfig, Kaktus, Kamel, Kamin, Kamm, Kanal, Kaninchen, Kapelle, Kapitän, Karneval, Karotte, Karte
    Kartoffel, Käse, Kasse, Kater, Kegel, Keks, Keller, Kerze, Kessel, Kette, Kiefer, Kies, Kissen, Kiste, Klammer
    Klavier, Klebeband, Klee, Klempner, Klingel, Klippe, Kloster, Knete, Knie, Knoblauch, Knochen, Knopf, Knoten, Koffer
    Kohl, Kohle, Komet, Kompass, Konzert, Korb, Korken, Korn, Kragen, Krake, Kran, Kranz, Kreide, Kreis, Kreuz, Krimi
    Krone, Kröte, Krümel, Küche, Kugel, Kühlschrank, Kupfer, Kürbis, Kurve, Kuss, Küste, Kutsche, Lager, Lakritz
    Lametta, Lampe, Laster, Laterne, Lauch, Lawine, Leder, Lehrer, Leiter, Leuchtturm, Linse, Lippe, Loch, Locke, Löffel
    Löwe, Luft, Lunge, Lupe, Mähne, Mandel, Mantel, Märchen, Marder, Marmelade, Maske, Mast, Matratze, Mauer, Maulwurf
    Maus, Mehl, Melone, Messer, Miete, Milch, Mine, Mond, Moor, Moos, Motte, Möwe, Mücke, Müll, Mund, Murmel, Muschel
    Muskel, Mutter, Mütze, Nabel, Nachbar, Nadel, Nagel, Narbe, Nase, Nebel, Nelke, Netz, Niere, Note, Nudel, Nuss, Oase
    Ofen, Ohr, Olive, Oma, Orden, Orgel, Paddel, Paket, Palme, Panne, Papagei, Pappe, Pass, Pate, Pause, Perle, Perücke
    Pfanne, Pfau, Pfeffer, Pfeife, Pfeil, Pferd, Pflaster, Pflaume, Pickel, Pilz, Pinsel, Pirat, Pizza, Plakat, Platte
    Polizei, Pommes, Pony, Post, Praline, Presse, Prüfung, Puder, Pudding, Pumpe, Punkt, Puppe, Quark, Qualle, Quelle
    Quittung, Rad, Rahmen, Rakete, Rand, Rasen, Rassel, Rätsel, Raupe, Rechen, Regal, Regen, Reifen, Reis, Rezept
    Rinde, Ritter, Rock, Röhre, Rolle, Rose, Rost, Rücken, Ruder, Rutsche, Säge, Sahne, Salat, Salz, Sarg, Sattel, Sauna
    Säule, Schach, Schal, Schale, Schalter, Schatten, Schatz, Schaukel, Schaum, Scheibe, Schere, Scheune, Schild
    Schildkröte, Schimmel, Schinken, Schirm, Schlafsack, Schlager, Schlamm, Schlange, Schlauch, Schleife, Schleuse
    Schlitten, Schloss, Schlucht, Schlüssel, Schmuck, Schnabel, Schnalle, Schnecke, Schnee, Schnupfen, Schnur, Schokolade
    Schornstein, Schramme, Schraube, Schublade, Schuppen, Schürze, Schüssel, Schuster, Schwamm, Schwan, Schwanz
    Schwein, Seife, Seil, Senf, Sessel, Sieb, Silber, Socke, Sofa, Sohle, Sommer, Sonnenbrand, Spargel, Spatz, Speiche
    Speicher, Sperre, Spiegel, Spinne, Splitter, Spritze, Spülmaschine, Stachel, Stall, Stamm, Star, Staub, Stau, Stecker
    Steuer, Stich, Stiefel, Stift, Stock, Stollen, Storch, Strand, Strauß, Streich, Streichholz, Streifen, Strich
    Strom, Strumpf, Stufe, Sturm, Sumpf, Suppe, Tafel, Tanne, Tasche, Tasse, Tau, Taube, Taucher, Taufe, Teich, Teig
    Teller, Teppich, Tinte, Toast, Ton, Topf, Tor, Torte, Trauben, Traum, Treppe, Trichter, Trommel, Tropfen, Truhe
    Tulpe, Tunnel, Turm, Übung, Ufer, Uhr, Umzug, Urlaub, Verband, Verkehr, Vorhang, Vulkan, Waage, Wachs, Waffel, Wanne
    Wanze, Wärmflasche, Warze, Weide, Weiher, Wecker, Welle, Werkzeug, Wespe, Weste, Wette, Wiese, Wimper, Windel
    Wippe, Wolf, Wolke, Wolle, Wurst, Wurzel, Wüste, Zahn, Zange, Zapfen, Zaun, Zebra, Zeh, Zeitung, Zelt, Zeugnis
    Ziege, Ziegel, Zirkel, Zirkus, Zitrone, Zoll, Zopf, Zucker, Zug, Zunge, Zwerg, Zwiebel, Zwilling`),
};
