import type { Language } from "../geobingo/words.ts";

/** Two words that a hint can easily be true for at the same time. Either one can be the secret word. */
export type Pair = { word: string; similar?: string };

export const CATEGORIES = [
  "food", "drinks", "animals", "home", "clothes", "places", "jobs", "sport", "screen", "people", "brands", "nature", "travel", "music", "life",
] as const;
export type Category = (typeof CATEGORIES)[number];

// Written for this game. The two languages are not translations of each other.
const pairs = (text: string): readonly Pair[] => text.trim().split(/\s*[\n,]\s*/).map((pair) => {
  const [word, similar] = pair.split("/") as [string, string];
  return { word, similar };
});

export const WORDS: Record<Language, Record<Category, readonly Pair[]>> = {
  en: {
    food: pairs(`
      Pizza/Calzone, Burger/Hot dog, Pancake/Waffle, Sushi/Spring roll, Spaghetti/Lasagne, Ice cream/Frozen yoghurt
      Chocolate/Caramel, Popcorn/Crisps, Ketchup/Mayonnaise, Butter/Margarine, Omelette/Scrambled eggs, Croissant/Bagel
      Strawberry/Raspberry, Lemon/Lime, Banana/Mango, Cucumber/Courgette, Garlic/Onion, Taco/Burrito, Honey/Maple syrup
      Doughnut/Muffin, Bacon/Ham, Rice/Couscous, Cornflakes/Muesli, Kebab/Falafel, Pumpkin/Sweet potato, Chewing gum/Lollipop
    `),
    drinks: pairs(`
      Coffee/Espresso, Camomile tea/Lemonade, Cola/Root beer, Orange juice/Smoothie, Beer/Cider, Red wine/Champagne, Vodka/Gin
      Water/Ginger ale, Milk/Hot chocolate, Energy drink/Iced coffee, Mojito/Margarita, Whisky/Rum, Milkshake/Bubble tea
      Tomato juice/Soup, Yoghurt drink/Protein shake, Tequila/Schnapps, Tap/Garden hose, Straw/Ice cube, Teapot/Coffee machine
      Wine glass/Mug, Bottle/Can, Pub/Beer garden, Hangover/Jet lag, Barista/Bartender, Corkscrew/Bottle opener
    `),
    animals: pairs(`
      Dog/Wolf, Cat/Fox, Lion/Tiger, Dolphin/Shark, Elephant/Rhino, Horse/Zebra, Frog/Toad, Bee/Wasp, Penguin/Seagull
      Rabbit/Hamster, Mouse/Rat, Crocodile/Lizard, Owl/Eagle, Chicken/Duck, Cow/Goat, Pig/Wild boar, Spider/Scorpion
      Snake/Worm, Butterfly/Moth, Giraffe/Camel, Octopus/Jellyfish, Gorilla/Chimpanzee, Polar bear/Panda, Hedgehog/Porcupine
      Snail/Turtle, Mosquito/Fly, Parrot/Flamingo, Squirrel/Beaver
    `),
    home: pairs(`
      Sofa/Armchair, Fridge/Freezer, Shower/Bathtub, Bed/Hammock, Fork/Spoon, Broom/Vacuum cleaner, Lamp/Candle, Mirror/Window
      Pillow/Blanket, Toaster/Microwave, Dishwasher/Washing machine, Carpet/Curtain, Key/Doorbell, Scissors/Knife, Hammer/Screwdriver
      Umbrella/Raincoat, Toothbrush/Hairbrush, Towel/Bathrobe, Soap/Shampoo, Alarm clock/Wristwatch, Bookshelf/Wardrobe
      Balcony/Terrace, Cellar/Attic, Stairs/Ladder, Rubbish bin/Laundry basket, Toilet paper/Tissues, Frying pan/Saucepan
    `),
    clothes: pairs(`
      T-shirt/Tank top, Jeans/Leggings, Hoodie/Jumper, Socks/Slippers, Trainers/Football boots, High heels/Flip-flops, Hat/Helmet
      Scarf/Tie, Gloves/Mittens, Bikini/Underwear, Dress/Skirt, Belt/Braces, Sunglasses/Snorkel, Wedding ring/Cufflinks, Necklace/Bracelet
      Backpack/Handbag, Pyjamas/Onesie, Suit/Tuxedo, Wig/Fake beard, Lipstick/Nail polish, Zip/Button, Tattoo/Piercing
      Wallet/Purse, Bridal veil/Cape, Apron/Lab coat
    `),
    places: pairs(`
      Supermarket/Department store, Cinema/Theatre, Library/Bookshop, Hospital/Pharmacy, Swimming pool/Water park, Zoo/Farm, Gym/Playground
      Airport/Train station, Hotel/Hostel, Restaurant/Canteen, Beach/Desert island, Museum/Art gallery, Prison/Boarding school
      Church/Temple, Casino/Arcade, Nightclub/Karaoke bar, Castle/Palace, Petrol station/Car wash, Campsite/Festival, Lighthouse/Windmill
      Paris/Rome, New York/Las Vegas, London/Dublin, Egypt/Mexico, Hawaii/Ibiza, Haunted house/Escape room, Graveyard/Pyramid
    `),
    jobs: pairs(`
      Teacher/Coach, Doctor/Vet, Nurse/Midwife, Police officer/Security guard, Firefighter/Lifeguard, Pilot/Astronaut, Chef/Baker
      Hairdresser/Make-up artist, Plumber/Electrician, Lawyer/Judge, Actor/Stuntman, Magician/Clown, Waiter/Flight attendant
      Taxi driver/Chauffeur, Farmer/Gardener, Postman/Courier, Spy/Detective, Journalist/Author, Dentist/Surgeon, Butcher/Fisherman
      Influencer/Model, Photographer/Painter, Programmer/Hacker, Pirate/Knight, Babysitter/Dog walker, President/King
    `),
    sport: pairs(`
      Football/Handball, Tennis/Badminton, Basketball/Volleyball, Skiing/Snowboarding, Boxing/Wrestling, Swimming/Diving
      Marathon/Triathlon, Golf/Croquet, Bowling/Darts, Chess/Draughts, Cycling/Spinning class, Surfing/Skateboarding, Yoga/Pilates
      Climbing/Hiking, Ice hockey/Figure skating, Judo/Karate, Archery/Javelin, Rugby/American football, Table tennis/Air hockey
      Horse riding/Rodeo, Referee/Goalkeeper, Gold medal/Trophy, Olympics/World Cup, Trampoline/Bouncy castle, Push-up/Squat
      Red card/Penalty kick
    `),
    screen: pairs(`
      Harry Potter/The Lord of the Rings, Star Wars/Guardians of the Galaxy, Titanic/Avatar, Shrek/Ice Age, The Lion King/Jungle Book
      Toy Story/Cars, Finding Nemo/Jaws, Batman/Iron Man, Spider-Man/Superman, Game of Thrones/Vikings, Friends/How I Met Your Mother
      The Simpsons/Family Guy, Stranger Things/It, Breaking Bad/Money Heist, SpongeBob/Tom and Jerry, James Bond/Mission: Impossible
      Jurassic Park/King Kong, Frozen/Cinderella, The Matrix/Inception, Pirates of the Caribbean/Indiana Jones, Squid Game/Battle Royale
      Home Alone/The Grinch, Twilight/Dracula, Pokémon/Digimon, Minecraft/Roblox, Super Mario/Sonic, Fortnite/Call of Duty, The Sims/Animal Crossing
    `),
    people: pairs(`
      Taylor Swift/Beyoncé, Michael Jackson/Elvis Presley, Lionel Messi/Cristiano Ronaldo, Albert Einstein/Isaac Newton, Cleopatra/Julius Caesar
      Leonardo da Vinci/Vincent van Gogh, Mozart/Beethoven, Napoleon/Alexander the Great, Elon Musk/Bill Gates, Santa Claus/Easter Bunny
      Vampire/Werewolf, Zombie/Mummy, Witch/Fairy, Dragon/Dinosaur, Unicorn/Pegasus, Mermaid/Siren, Robot/Alien, Ghost/Skeleton
      Robin Hood/Zorro, Sherlock Holmes/Hercule Poirot, Snow White/Sleeping Beauty, Peter Pan/Tarzan, Mickey Mouse/Bugs Bunny
      Barbie/Lara Croft, Superhero/Wizard, Darth Vader/Voldemort
    `),
    brands: pairs(`
      McDonald's/Burger King, Coca-Cola/Pepsi, Apple/Samsung, Nike/Adidas, Instagram/Snapchat, TikTok/YouTube, Netflix/Disney+
      Spotify/SoundCloud, WhatsApp/Telegram, Google/Wikipedia, Amazon/eBay, IKEA/Lego, PlayStation/Xbox, Nintendo Switch/Game Boy
      BMW/Mercedes, Ferrari/Lamborghini, Tesla/Toyota, Starbucks/Dunkin', Nutella/Kinder Surprise, Oreo/KitKat, Haribo/Skittles
      Red Bull/Monster, Tinder/LinkedIn, Uber/Airbnb, H&M/Zara, Gucci/Louis Vuitton, Twitch/Discord, ChatGPT/Siri
    `),
    nature: pairs(`
      Sun/Moon, Rain/Snow, Thunder/Lightning, Volcano/Earthquake, Forest/Jungle, Mountain/Hill, River/Waterfall, Lake/Puddle
      Rainbow/Northern lights, Rose/Tulip, Sunflower/Daisy, Cactus/Palm tree, Mushroom/Moss, Hurricane/Tornado, Fog/Smoke, Cave/Tunnel
      Star/Planet, Sand/Mud, Iceberg/Glacier, Spring/Autumn, Sunrise/Sunset, Diamond/Gold, Leaf/Feather, Coral reef/Aquarium
      Grass/Hay, Fire/Lava, Meteorite/Satellite
    `),
    travel: pairs(`
      Car/Lorry, Bicycle/Scooter, Aeroplane/Helicopter, Train/Tram, Underground/Lift, Motorbike/Moped, Boat/Submarine
      Cruise ship/Ferry, Rocket/Hot-air balloon, Tractor/Digger, Ambulance/Fire engine, Caravan/Tent, Sailing boat/Surfboard
      Traffic light/Zebra crossing, Traffic jam/Queue, Passport/Driving licence, Suitcase/Wheelie bin, Map/Compass, Postcard/Selfie
      Bridge/Pier, Motorway/Racetrack, Seat belt/Airbag, Roundabout/Crossroads, Parking ticket/Speeding fine, Roller coaster/Ferris wheel
      Sun cream/Aftersun
    `),
    music: pairs(`
      Guitar/Violin, Piano/Accordion, Drums/Xylophone, Trumpet/Saxophone, Flute/Recorder, Harp/Banjo, Microphone/Megaphone
      Headphones/Loudspeaker, Rapper/Beatboxer, DJ/Conductor, Orchestra/Choir, Opera/Musical, Techno/Dubstep, Heavy metal/Punk
      Jazz/Blues, Vinyl record/CD, Radio/Podcast, Concert/Open mic night, Karaoke/Singing in the shower, Queen/ABBA, The Beatles/The Rolling Stones
      Lullaby/National anthem, Ballet/Breakdance, Band/Boy group, Playlist/Mixtape, Whistling/Humming, Salsa/Tango
    `),
    life: pairs(`
      Birthday/Wedding, Christmas/Easter, Halloween/Carnival, New Year's Eve/Bonfire night, First date/Job interview, Homework/Exam
      Blackboard/Whiteboard, Pencil/Pen, Calculator/Remote control, Group chat/Email, Password/PIN, Sleepover/Camping trip, Hide and seek/Tag
      Truth or dare/Spin the bottle, Monopoly/Risk, Poker/Blackjack, Crossword/Sudoku, Sauna/Hot tub, Massage/Acupuncture, Kiss/Hug
      Nightmare/Déjà vu, Fever/Sunburn, Hiccups/Sneeze, Snoring/Sleepwalking, Lottery/Bingo, Diary/Calendar, Fireworks/Confetti
      Snowman/Scarecrow, Pocket money/Tip, April Fools' joke/White lie
    `),
  },
  de: {
    food: pairs(`
      Pizza/Flammkuchen, Döner/Dürüm, Currywurst/Bratwurst, Pommes/Kroketten, Schnitzel/Cordon bleu, Pfannkuchen/Waffel, Brezel/Brötchen
      Spätzle/Gnocchi, Knödel/Kartoffelpuffer, Maultaschen/Ravioli, Lasagne/Moussaka, Sushi/Frühlingsrolle, Ketchup/Mayo, Nutella/Marmelade
      Käsefondue/Raclette, Berliner/Donut, Apfelstrudel/Käsekuchen, Spaghettieis/Sahnetorte, Gummibärchen/Lakritz, Chips/Popcorn
      Erdbeere/Himbeere, Zitrone/Limette, Gurke/Zucchini, Knoblauch/Zwiebel, Müsli/Haferbrei, Spiegelei/Rührei, Sauerkraut/Rotkohl, Lebkuchen/Spekulatius
    `),
    drinks: pairs(`
      Kaffee/Espresso, Cola/Spezi, Apfelschorle/Eistee, Bier/Radler, Glühwein/Kinderpunsch, Sekt/Weißwein, Wodka/Korn, Jägermeister/Eierlikör
      Mineralwasser/Leitungswasser, Kakao/Milchshake, Orangensaft/Smoothie, Hafermilch/Kokosmilch, Club-Mate/Red Bull, Aperol Spritz/Hugo
      Kamillentee/Pfefferminztee, Mojito/Caipirinha, Whisky/Rum, Biergarten/Kneipe, Strohhalm/Eiswürfel, Thermoskanne/Trinkflasche
      Weinglas/Maßkrug, Kater/Jetlag, Bierkasten/Zapfanlage, Kaffeemaschine/Wasserkocher, Korkenzieher/Flaschenöffner
    `),
    animals: pairs(`
      Hund/Wolf, Katze/Fuchs, Löwe/Tiger, Delfin/Hai, Elefant/Nashorn, Pferd/Esel, Frosch/Kröte, Biene/Wespe, Pinguin/Möwe, Kaninchen/Hamster
      Maus/Ratte, Krokodil/Eidechse, Eule/Adler, Huhn/Ente, Kuh/Ziege, Schwein/Schaf, Spinne/Skorpion, Schlange/Regenwurm
      Schmetterling/Motte, Giraffe/Kamel, Krake/Qualle, Gorilla/Schimpanse, Eisbär/Panda, Igel/Maulwurf, Schnecke/Schildkröte, Mücke/Fliege
      Papagei/Flamingo, Eichhörnchen/Biber, Dackel/Mops, Reh/Hirsch
    `),
    home: pairs(`
      Sofa/Sessel, Kühlschrank/Gefriertruhe, Dusche/Badewanne, Bett/Hängematte, Gabel/Löffel, Besen/Staubsauger, Lampe/Kerze, Spiegel/Fenster
      Kopfkissen/Bettdecke, Toaster/Mikrowelle, Spülmaschine/Waschmaschine, Teppich/Vorhang, Schlüssel/Türklingel, Schere/Messer
      Hammer/Schraubenzieher, Regenschirm/Gummistiefel, Zahnbürste/Haarbürste, Handtuch/Bademantel, Seife/Shampoo, Wecker/Armbanduhr
      Bücherregal/Kleiderschrank, Balkon/Terrasse, Keller/Dachboden, Treppe/Leiter, Mülleimer/Wäschekorb, Klopapier/Taschentuch
      Bratpfanne/Kochtopf, Gelber Sack/Altglascontainer
    `),
    clothes: pairs(`
      T-Shirt/Unterhemd, Jeans/Leggings, Kapuzenpulli/Strickjacke, Socken/Hausschuhe, Turnschuhe/Fußballschuhe, Stöckelschuhe/Flipflops
      Mütze/Helm, Schal/Krawatte, Handschuhe/Topflappen, Bikini/Unterwäsche, Kleid/Rock, Gürtel/Hosenträger, Brille/Schnorchel
      Ehering/Ohrring, Halskette/Armband, Rucksack/Handtasche, Schlafanzug/Jogginghose, Dirndl/Brautkleid, Lederhose/Badehose
      Perücke/Falscher Bart, Lippenstift/Nagellack, Reißverschluss/Knopf, Tattoo/Piercing, Geldbeutel/Bauchtasche, Schürze/Arztkittel
    `),
    places: pairs(`
      Supermarkt/Flohmarkt, Kino/Theater, Bücherei/Buchladen, Krankenhaus/Apotheke, Freibad/Baggersee, Zoo/Bauernhof, Fitnessstudio/Spielplatz
      Flughafen/Bahnhof, Hotel/Jugendherberge, Restaurant/Kantine, Strand/Einsame Insel, Museum/Kunstgalerie, Gefängnis/Internat, Kirche/Moschee
      Spielbank/Spielhalle, Disco/Karaokebar, Burg/Schloss, Tankstelle/Waschanlage, Campingplatz/Festival, Leuchtturm/Windmühle
      Berlin/Hamburg, München/Wien, Mallorca/Ibiza, Paris/Rom, Oktoberfest/Weihnachtsmarkt, Geisterhaus/Escape Room, Friedhof/Pyramide
      Baumarkt/Möbelhaus
    `),
    jobs: pairs(`
      Lehrer/Trainer, Arzt/Sanitäter, Krankenpfleger/Hebamme, Polizist/Türsteher, Feuerwehrmann/Bademeister, Pilot/Astronaut, Koch/Bäcker
      Friseur/Maskenbildner, Klempner/Elektriker, Anwalt/Richter, Schauspieler/Stuntman, Zauberer/Clown, Kellner/Flugbegleiter
      Taxifahrer/Busfahrer, Landwirt/Gärtner, Postbote/Pizzabote, Spion/Detektiv, Journalist/Schriftsteller, Zahnarzt/Chirurg
      Metzger/Fischer, Influencer/Model, Fotograf/Maler, Programmierer/Hacker, Pirat/Ritter, Babysitter/Erzieher, Bundeskanzler/König
      Schornsteinfeger/Dachdecker
    `),
    sport: pairs(`
      Fußball/Handball, Tennis/Federball, Basketball/Volleyball, Skifahren/Snowboarden, Boxen/Ringen, Schwimmen/Tauchen, Marathon/Triathlon
      Golf/Hockey, Kegeln/Dart, Schach/Dame, Radfahren/Spinning, Surfen/Skateboarden, Yoga/Pilates, Klettern/Wandern, Eishockey/Eiskunstlauf
      Judo/Karate, Bogenschießen/Speerwurf, Rugby/American Football, Tischtennis/Tischkicker, Reiten/Rodeo, Schiedsrichter/Torwart
      Goldmedaille/Pokal, Olympia/Weltmeisterschaft, Trampolin/Hüpfburg, Liegestütze/Kniebeugen, Rote Karte/Elfmeter, Seepferdchen/Bundesjugendspiele
      Bayern München/Borussia Dortmund
    `),
    screen: pairs(`
      Harry Potter/Der Herr der Ringe, Star Wars/Guardians of the Galaxy, Titanic/Avatar, Shrek/Ice Age, König der Löwen/Dschungelbuch, Findet Nemo/Der weiße Hai
      Batman/Iron Man, Spider-Man/Superman, Game of Thrones/Vikings, Friends/How I Met Your Mother, Die Simpsons/Family Guy, Stranger Things/Es
      Breaking Bad/Haus des Geldes, SpongeBob/Tom und Jerry, James Bond/Mission: Impossible, Jurassic Park/King Kong, Die Eiskönigin/Aschenputtel
      Matrix/Inception, Fluch der Karibik/Indiana Jones, Squid Game/Die Tribute von Panem, Kevin allein zu Haus/Der Grinch, Tatort/Wer wird Millionär
      Tagesschau/Wetterbericht, Dschungelcamp/Big Brother, Fack ju Göhte/Der Schuh des Manitu, Pokémon/Digimon, Minecraft/Roblox, Super Mario/Sonic
      Sandmännchen/Biene Maja, Die Sendung mit der Maus/Löwenzahn
    `),
    people: pairs(`
      Taylor Swift/Beyoncé, Michael Jackson/Elvis Presley, Lionel Messi/Cristiano Ronaldo, Manuel Neuer/Thomas Müller, Albert Einstein/Isaac Newton
      Kleopatra/Julius Cäsar, Goethe/Schiller, Mozart/Beethoven, Angela Merkel/Olaf Scholz, Helene Fischer/Lena Meyer-Landrut
      Thomas Gottschalk/Günther Jauch, Heidi Klum/Dieter Bohlen, Weihnachtsmann/Osterhase, Vampir/Werwolf, Zombie/Mumie, Hexe/Zahnfee
      Drache/Dinosaurier, Einhorn/Pegasus, Roboter/Außerirdischer, Gespenst/Skelett, Robin Hood/Winnetou, Sherlock Holmes/Die drei Fragezeichen
      Schneewittchen/Dornröschen, Pippi Langstrumpf/Räuber Hotzenplotz, Micky Maus/Donald Duck, Benjamin Blümchen/Bibi Blocksberg
      Asterix/Lucky Luke, Darth Vader/Voldemort
    `),
    brands: pairs(`
      McDonald's/Burger King, Coca-Cola/Pepsi, Apple/Samsung, Adidas/Puma, Aldi/Lidl, Edeka/Rewe, dm/Rossmann, Instagram/Snapchat, TikTok/YouTube
      Netflix/Disney+, Spotify/SoundCloud, WhatsApp/Telegram, Google/Wikipedia, Amazon/eBay, IKEA/Lego, PlayStation/Xbox, BMW/Mercedes, Porsche/Ferrari
      Volkswagen/Opel, Milka/Ritter Sport, Haribo/Katjes, Kinderriegel/Überraschungsei, Tinder/Parship, Deutsche Bahn/Lufthansa, Flixbus/BlaBlaCar
      Playmobil/Barbie, Tupperware/Thermomix, Bild-Zeitung/Bravo
    `),
    nature: pairs(`
      Sonne/Mond, Regen/Schnee, Donner/Blitz, Vulkan/Erdbeben, Wald/Dschungel, Berg/Hügel, Fluss/Wasserfall, Teich/Pfütze, Regenbogen/Polarlicht
      Rose/Tulpe, Sonnenblume/Gänseblümchen, Kaktus/Palme, Pilz/Moos, Orkan/Tornado, Nebel/Rauch, Höhle/Tunnel, Stern/Planet, Sand/Matsch
      Eisberg/Gletscher, Frühling/Herbst, Sonnenaufgang/Abendrot, Diamant/Gold, Blatt/Feder, Korallenriff/Aquarium, Gras/Heu, Feuer/Lava
      Tannenbaum/Eiche, Nordsee/Bodensee
    `),
    travel: pairs(`
      Auto/Lastwagen, Fahrrad/E-Scooter, Flugzeug/Hubschrauber, ICE/Regionalbahn, Straßenbahn/Linienbus, Motorrad/Mofa, Tretboot/Luftmatratze
      Kreuzfahrtschiff/Fähre, Rakete/Heißluftballon, Traktor/Bagger, Krankenwagen/Feuerwehrauto, Wohnwagen/Zelt, Segelboot/Surfbrett, Ampel/Zebrastreifen
      Stau/Warteschlange, Reisepass/Führerschein, Koffer/Einkaufswagen, Landkarte/Kompass, Postkarte/Selfie, Brücke/Steg, Autobahn/Rennstrecke
      Sicherheitsgurt/Airbag, Kreisverkehr/Kreuzung, Strafzettel/Blitzerfoto, Achterbahn/Riesenrad, Klassenfahrt/Pauschalreise
    `),
    music: pairs(`
      Gitarre/Geige, Klavier/Akkordeon, Schlagzeug/Xylofon, Trompete/Saxofon, Blockflöte/Mundharmonika, Harfe/Ukulele, Mikrofon/Megafon
      Kopfhörer/Lautsprecher, Rapper/Beatboxer, DJ/Dirigent, Orchester/Chor, Oper/Musical, Techno/Schlager, Heavy Metal/Punk, Jazz/Blues
      Schallplatte/Kassette, Radio/Podcast, Konzert/Straßenmusik, Karaoke/Singen unter der Dusche, Queen/ABBA, Die Ärzte/Die Toten Hosen
      Rammstein/Scooter, Schlaflied/Nationalhymne, Ballett/Breakdance, Boygroup/Blaskapelle, Pfeifen/Summen, Polonaise/Macarena
    `),
    life: pairs(`
      Geburtstag/Hochzeit, Weihnachten/Ostern, Halloween/Karneval, Silvester/Osterfeuer, Erstes Date/Vorstellungsgespräch, Hausaufgaben/Klassenarbeit
      Kreide/Edding, Bleistift/Kugelschreiber, Taschenrechner/Fernbedienung, Gruppenchat/E-Mail, Passwort/Geheimzahl, Übernachtungsparty/Zeltlager
      Verstecken/Fangen, Wahrheit oder Pflicht/Flaschendrehen, Monopoly/Risiko, Uno/Skat, Mensch ärgere dich nicht/Mau-Mau, Kreuzworträtsel/Sudoku
      Sauna/Whirlpool, Massage/Akupunktur, Kuss/Umarmung, Albtraum/Déjà-vu, Fieber/Sonnenbrand, Schluckauf/Niesen, Schnarchen/Schlafwandeln
      Lotto/Bingo, Tagebuch/Kalender, Feuerwerk/Konfetti, Schneemann/Vogelscheuche, Taschengeld/Trinkgeld, Schultüte/Zeugnis
    `),
  },
};
