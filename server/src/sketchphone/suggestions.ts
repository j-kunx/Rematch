import type { Language } from "../geobingo/words.ts";

/** Ideas for the first sentence of a book. */
export const SUGGESTIONS: Record<Language, string[]> = {
  en: `
A penguin works as a lifeguard
The moon forgot its keys
Grandma wins an arm wrestling match against a bear
A snail gets a speeding ticket
Two ghosts are afraid of a toddler
A pirate is seasick
The dentist has a crocodile as a patient
A cow jumps on a trampoline
The snowman goes on holiday to the beach
A cat drives the bus to school
A giraffe is stuck in a lift
The king lost his crown in the toilet
A vampire orders tomato soup
Three frogs start a rock band
A robot falls in love with a toaster
The fish walks its human in the park
A knight fights against a vacuum cleaner
An octopus knits eight socks
A dinosaur tries to make its bed
The postman is chased by a sausage dog
A witch parks her broom in a no parking zone
An astronaut finds chewing gum on Mars
The pigeons hold a secret meeting
A hedgehog looks for a hairdresser
Santa Claus is stuck in the chimney
A shark goes to swimming lessons
The unicorn eats a kebab
A mummy runs out of toilet paper
An elephant hides behind a flower
The baker built a house out of bread
A mermaid takes a bath
A monkey steals the teacher's glasses
The zombie is on a diet
A duck pays with a credit card
Someone proposes with an onion ring
The horse rides the cowboy
A potato lies on the sofa and watches TV
A dragon lights the birthday candles
The sheep cannot fall asleep and counts people
A clown is stuck in traffic
A bee is allergic to flowers
The doctor listens to a teddy bear's heart
A crab wins at rock, paper, scissors
A ninja sneezes at the worst moment
The lighthouse is afraid of the dark
Aliens steal a garden gnome
A mole buys new glasses
A kangaroo works for the parcel service
The skeleton drinks milk
A banana slips on a person
A goose guards the museum
The chef cries because of an onion
A squirrel robs a bank
A turtle carries its house up the stairs
The tooth fairy opens a savings account
A cactus wants a hug
A spider waits for likes on its web
Two dogs play chess in the park
A man irons his pizza
The princess kisses the wrong frog
A hamster powers the whole city
A sloth runs a marathon
The scarecrow made friends with the birds
A bull works in a china shop
A yeti opens an ice cream van
The magician pulls a lion out of his hat
A flamingo stands on the wrong leg
An angry cloud rains on just one man
The camel drinks through a very long straw
A mosquito goes to the blood bank
Somebody walks a crocodile on a lead
A baby is the boss of the company
A whale is stuck in the bathtub
The mouse sets a trap for the cat
A gorilla plays the violin
A cheese runs away from the mice
A policeman arrests a balloon
The bride throws a cactus
A chicken crosses the road on a skateboard
A bat sleeps the right way up
The tree hugs a man
A wizard turns his boss into a chair
The fridge is hungry at midnight
A parrot tells all the secrets
An ant lifts a car
Two snowmen have a snowball fight
A seal applauds at the opera
Somebody is fishing in the toilet
The lion is afraid of the hairdryer
A bear orders honey at the bar
A fly in the soup asks for a towel
The sun wears sunglasses
A tortoise overtakes a sports car
A farmer milks a snowman
The burger eats a person
A detective looks for his own hat, which he is wearing
A panda paints a zebra crossing
A zebra complains about its pyjamas
Dracula goes to the dentist
A rubber duck commands a warship
An owl falls asleep at night
A family moves into a giant shoe
The dog ate the homework and got an A
A pig jumps out of a plane
A fox sells tickets for the hen house
The spaghetti tie themselves into a knot
A caveman discovers the smartphone
The mountain has a cold
A wolf wears grandma's glasses
A giant plants tiny trees
Two worms share an apple
A superhero is stuck in a phone box
The volcano spits out popcorn
A fireman waters his flowers with the fire engine
Somebody uses a cat as a hat
A beaver opens a furniture shop
A tennis match between two octopuses
The rain falls upwards
An old lady rides a motorbike through the supermarket
A donkey is elected mayor
A carrot escapes from a rabbit
A traffic light changes its favourite colour
The statue needs the toilet
A bird builds a nest in a man's beard
A sumo wrestler dances ballet
The clown fish does not get the joke
A moose crashes a wedding
A gingerbread man looks in the mirror and gets hungry
The cloud has a haircut
A lobster cooks the cook
A hippo steps on the bathroom scales
Somebody surfs on an ironing board
An egg is afraid of breakfast
A devil turns down the heating
An angel gets caught in the washing line
A deer drives and sees a human in the headlights
A plumber finds a sea monster in the sink
The hotdog enters a dog show
A lonely sock looks for its partner
The castle is made of cheese
A frog gives a speech to flies
A cowboy rides a rocking chair
The vegetables vote against the cook
Two astronauts have a barbecue on the moon
A tiger has painted on its stripes
The librarian screams at a book
A cuckoo clock with a real chicken
An iceberg takes a hot shower
A wasp studies how to be nice
A ship sails through the desert
The teacher is asleep and the class is quiet
A magnet attracts a whole kitchen
A dog reads the newspaper to its owner
An umbrella flies south for the winter
A man argues with his satnav in the middle of a lake
A snake tries on shoes
A llama gives a job interview
A judge sentences a cake
The pumpkin is dressed up as a human
A camel is stuck in a revolving door
A goldfish watches a film about sharks`.trim().split("\n"),
  de: `
Ein Pinguin arbeitet als Bademeister
Der Mond hat seinen Schlüssel vergessen
Oma gewinnt im Armdrücken gegen einen Bären
Eine Schnecke wird geblitzt
Zwei Gespenster haben Angst vor einem Kleinkind
Ein Pirat ist seekrank
Der Zahnarzt behandelt ein Krokodil
Eine Kuh springt Trampolin
Der Schneemann macht Urlaub am Strand
Eine Katze fährt den Schulbus
Eine Giraffe steckt im Aufzug fest
Dem König ist die Krone ins Klo gefallen
Ein Vampir bestellt Tomatensuppe
Drei Frösche gründen eine Rockband
Ein Roboter verliebt sich in einen Toaster
Der Fisch geht mit seinem Menschen Gassi
Ein Ritter kämpft gegen einen Staubsauger
Ein Tintenfisch strickt acht Socken
Ein Dinosaurier versucht, sein Bett zu machen
Der Postbote wird von einem Dackel gejagt
Eine Hexe parkt ihren Besen im Halteverbot
Ein Astronaut tritt auf dem Mars in Kaugummi
Die Tauben halten eine geheime Sitzung ab
Ein Igel sucht einen Friseur
Der Weihnachtsmann steckt im Schornstein fest
Ein Hai macht das Seepferdchen
Das Einhorn isst einen Döner
Der Mumie geht das Klopapier aus
Ein Elefant versteckt sich hinter einer Blume
Der Bäcker hat ein Haus aus Brot gebaut
Eine Meerjungfrau nimmt ein Bad
Ein Affe klaut die Brille der Lehrerin
Der Zombie macht Diät
Eine Ente zahlt mit Karte
Jemand macht einen Heiratsantrag mit einem Zwiebelring
Das Pferd reitet auf dem Cowboy
Eine Kartoffel liegt auf dem Sofa und schaut fern
Ein Drache zündet die Geburtstagskerzen an
Das Schaf kann nicht schlafen und zählt Menschen
Ein Clown steht im Stau
Eine Biene ist allergisch gegen Blumen
Die Ärztin hört das Herz eines Teddybären ab
Ein Krebs gewinnt bei Schere, Stein, Papier
Ein Ninja niest im falschen Moment
Der Leuchtturm hat Angst im Dunkeln
Außerirdische klauen einen Gartenzwerg
Ein Maulwurf kauft sich eine neue Brille
Ein Känguru trägt Pakete aus
Das Skelett trinkt Milch
Eine Banane rutscht auf einem Menschen aus
Eine Gans bewacht das Museum
Die Zwiebel weint wegen des Kochs
Ein Eichhörnchen überfällt eine Bank
Eine Schildkröte trägt ihr Haus in den dritten Stock
Die Zahnfee eröffnet ein Sparkonto
Ein Kaktus möchte umarmt werden
Eine Spinne wartet, dass jemand ihr Netz lobt
Zwei Hunde spielen Schach im Park
Ein Mann bügelt seine Pizza
Die Prinzessin küsst den falschen Frosch
Ein Hamster versorgt die ganze Stadt mit Strom
Ein Faultier läuft einen Marathon
Die Vogelscheuche ist mit den Vögeln befreundet
Ein Elefant arbeitet im Porzellanladen
Ein Yeti verkauft Eis am Stiel
Der Zauberer zieht einen Löwen aus dem Hut
Ein Flamingo steht auf dem falschen Bein
Eine wütende Wolke regnet nur auf einen Mann
Das Kamel trinkt aus einem sehr langen Strohhalm
Eine Mücke geht zur Blutspende
Jemand führt ein Krokodil an der Leine
Ein Baby ist Chef der Firma
Ein Wal steckt in der Badewanne fest
Die Maus stellt der Katze eine Falle
Ein Gorilla spielt Geige
Ein Käse flieht vor den Mäusen
Ein Polizist verhaftet einen Luftballon
Die Braut wirft einen Kaktus
Ein Huhn fährt mit dem Skateboard über die Straße
Eine Fledermaus schläft richtig herum
Der Baum umarmt einen Mann
Ein Zauberer verwandelt seinen Chef in einen Stuhl
Der Kühlschrank hat nachts Hunger
Ein Papagei verrät alle Geheimnisse
Eine Ameise hebt ein Auto hoch
Zwei Schneemänner machen eine Schneeballschlacht
Eine Robbe klatscht in der Oper
Jemand angelt im Klo
Der Löwe hat Angst vor dem Föhn
Ein Bär bestellt Honig an der Bar
Die Fliege in der Suppe verlangt ein Handtuch
Die Sonne trägt eine Sonnenbrille
Eine Schildkröte überholt einen Sportwagen
Ein Bauer melkt einen Schneemann
Der Burger isst einen Menschen
Ein Detektiv sucht den Hut, den er auf dem Kopf hat
Ein Panda malt einen Zebrastreifen
Ein Zebra beschwert sich über seinen Schlafanzug
Dracula muss zum Zahnarzt
Eine Badeente befehligt ein Kriegsschiff
Eine Eule schläft nachts ein
Eine Familie zieht in einen riesigen Schuh
Der Hund hat die Hausaufgaben gefressen und eine Eins bekommen
Ein Schwein springt mit dem Fallschirm ab
Ein Fuchs verkauft Eintrittskarten für den Hühnerstall
Die Spaghetti machen sich einen Knoten
Ein Steinzeitmensch entdeckt das Handy
Der Berg hat Schnupfen
Ein Wolf trägt Omas Brille
Ein Riese pflanzt winzige Bäume
Zwei Würmer teilen sich einen Apfel
Ein Superheld steckt in seinem Umhang fest
Der Vulkan spuckt Popcorn
Ein Feuerwehrmann gießt seine Blumen mit dem Löschauto
Jemand trägt eine Katze als Mütze
Ein Biber eröffnet ein Möbelhaus
Zwei Tintenfische spielen Tennis
Der Regen fällt nach oben
Eine alte Dame fährt mit dem Motorrad durch den Supermarkt
Ein Esel wird zum Bürgermeister gewählt
Eine Möhre flieht vor einem Hasen
Eine Ampel hat eine neue Lieblingsfarbe
Die Statue muss mal aufs Klo
Ein Vogel baut sein Nest im Bart eines Mannes
Ein Sumoringer tanzt Ballett
Der Clownfisch versteht den Witz nicht
Ein Elch platzt in eine Hochzeit
Ein Lebkuchenmann schaut in den Spiegel und bekommt Hunger
Die Wolke war beim Friseur
Ein Hummer kocht den Koch
Ein Nilpferd steigt auf die Waage
Jemand surft auf einem Bügelbrett
Ein Ei hat Angst vor dem Frühstück
Der Teufel dreht die Heizung runter
Ein Engel bleibt in der Wäscheleine hängen
Ein Reh sitzt am Steuer und sieht einen Menschen im Scheinwerferlicht
Ein Klempner findet ein Seeungeheuer im Waschbecken
Der Hotdog macht bei einer Hundeschau mit
Eine einsame Socke sucht ihre Partnerin
Das Schloss ist aus Käse
Ein Frosch hält eine Rede vor Fliegen
Ein Cowboy reitet auf einem Schaukelstuhl
Das Gemüse stimmt gegen den Koch
Zwei Astronauten grillen auf dem Mond
Ein Tiger hat sich seine Streifen aufgemalt
Die Bibliothekarin schreit ein Buch an
Eine Kuckucksuhr mit einem echten Huhn
Ein Eisberg duscht heiß
Eine Wespe lernt, nett zu sein
Ein Schiff fährt durch die Wüste
Der Lehrer schläft und die Klasse ist leise
Ein Magnet zieht eine ganze Küche an
Ein Hund liest seinem Herrchen die Zeitung vor
Ein Regenschirm fliegt im Winter nach Süden
Ein Mann streitet mitten im See mit seinem Navi
Eine Schlange probiert Schuhe an
Ein Lama führt ein Bewerbungsgespräch
Eine Richterin verurteilt eine Torte
Der Kürbis hat sich als Mensch verkleidet
Ein Kamel steckt in der Drehtür fest
Ein Goldfisch schaut einen Film über Haie
Ein Wildschwein sitzt im Bällebad
Der Osterhase verwechselt die Eier mit Kartoffeln
Eine Brezel macht Yoga`.trim().split("\n"),
};
