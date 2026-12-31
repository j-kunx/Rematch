/**
 * The titles, one per line: "Title | year | genre | other names that count as well".
 * Other names are separated by semicolons. "@Name" is not an answer, but the exact name to look the poster up with.
 */
const LISTS = {
  movies: `
    The Godfather | 1972 | crime | Der Pate; Godfather 1
    The Godfather Part II | 1974 | crime | The Godfather 2; Der Pate 2; Der Pate Teil 2
    Jaws | 1975 | horror | Der weiße Hai
    Taxi Driver | 1976 | crime
    Rocky | 1976 | drama
    Star Wars | 1977 | scifi | A New Hope; Star Wars A New Hope; Star Wars 4; Krieg der Sterne; Eine neue Hoffnung; @Star Wars (film)
    Grease | 1978 | comedy
    Halloween | 1978 | horror
    Superman | 1978 | action
    Alien | 1979 | horror
    Apocalypse Now | 1979 | drama
    Mad Max | 1979 | action
    The Shining | 1980 | horror | Shining
    The Empire Strikes Back | 1980 | scifi | Star Wars The Empire Strikes Back; Star Wars 5; Das Imperium schlägt zurück
    Airplane! | 1980 | comedy | Die unglaubliche Reise in einem verrückten Flugzeug
    Raiders of the Lost Ark | 1981 | action | Indiana Jones; Indiana Jones 1; Jäger des verlorenen Schatzes; Indiana Jones and the Raiders of the Lost Ark
    E.T. the Extra-Terrestrial | 1982 | scifi | ET; E.T.; E.T. Der Außerirdische
    Blade Runner | 1982 | scifi
    The Thing | 1982 | horror | Das Ding aus einer anderen Welt
    First Blood | 1982 | action | Rambo; Rambo First Blood; Rambo 1
    Scarface | 1983 | crime
    Return of the Jedi | 1983 | scifi | Star Wars Return of the Jedi; Star Wars 6; Die Rückkehr der Jedi-Ritter
    Ghostbusters | 1984 | comedy | Ghostbusters 1; Die Geisterjäger
    The Terminator | 1984 | scifi | Terminator 1
    Gremlins | 1984 | horror | Kleine Monster
    The Karate Kid | 1984 | action
    A Nightmare on Elm Street | 1984 | horror | Nightmare Mörderische Träume
    Beverly Hills Cop | 1984 | comedy
    The NeverEnding Story | 1984 | scifi | Die unendliche Geschichte
    Back to the Future | 1985 | scifi | Zurück in die Zukunft; Back to the Future 1; Zurück in die Zukunft 1
    The Breakfast Club | 1985 | comedy
    The Goonies | 1985 | action | Die Goonies
    Top Gun | 1986 | action
    Aliens | 1986 | scifi | Aliens Die Rückkehr; Alien 2; Aliens 2
    Ferris Bueller's Day Off | 1986 | comedy | Ferris Bueller; Ferris macht blau
    Labyrinth | 1986 | scifi | Die Reise ins Labyrinth
    Predator | 1987 | scifi
    Dirty Dancing | 1987 | drama
    RoboCop | 1987 | scifi
    Full Metal Jacket | 1987 | drama
    The Princess Bride | 1987 | comedy | Die Braut des Prinzen
    Die Hard | 1988 | action | Stirb langsam; Die Hard 1; Stirb langsam 1
    Beetlejuice | 1988 | comedy
    Rain Man | 1988 | drama
    Who Framed Roger Rabbit | 1988 | comedy | Roger Rabbit; Falsches Spiel mit Roger Rabbit
    Dead Poets Society | 1989 | drama | Der Club der toten Dichter; Club der toten Dichter
    Batman | 1989 | action
    Indiana Jones and the Last Crusade | 1989 | action | The Last Crusade; Indiana Jones 3; Indiana Jones und der letzte Kreuzzug; Der letzte Kreuzzug
    Goodfellas | 1990 | crime | Good Fellas Drei Jahrzehnte in der Mafia
    Home Alone | 1990 | comedy | Kevin allein zu Haus; Kevin allein zu Hause; Home Alone 1
    Pretty Woman | 1990 | drama
    Edward Scissorhands | 1990 | drama | Edward mit den Scherenhänden
    Total Recall | 1990 | scifi | Die totale Erinnerung
    The Silence of the Lambs | 1991 | crime | Das Schweigen der Lämmer
    Terminator 2: Judgment Day | 1991 | scifi | Terminator 2; Judgment Day; Tag der Abrechnung; Terminator 2 Tag der Abrechnung
    Point Break | 1991 | action | Gefährliche Brandung
    Hook | 1991 | action
    Reservoir Dogs | 1992 | crime
    Sister Act | 1992 | comedy
    Home Alone 2: Lost in New York | 1992 | comedy | Home Alone 2; Kevin allein in New York; Kevin 2
    Jurassic Park | 1993 | scifi | Jurassic Park 1
    Schindler's List | 1993 | drama | Schindlers Liste
    Mrs. Doubtfire | 1993 | comedy | Mrs. Doubtfire Das stachelige Kindermädchen
    Groundhog Day | 1993 | comedy | Und täglich grüßt das Murmeltier
    Cool Runnings | 1993 | comedy
    Pulp Fiction | 1994 | crime
    Forrest Gump | 1994 | drama
    The Shawshank Redemption | 1994 | drama | Shawshank; Shawshank Redemption; Die Verurteilten
    Léon: The Professional | 1994 | crime | Leon; The Professional; Leon der Profi
    The Mask | 1994 | comedy | Die Maske
    Dumb and Dumber | 1994 | comedy | Dumm und dümmer
    Speed | 1994 | action
    Ace Ventura: Pet Detective | 1994 | comedy | Ace Ventura; Ace Ventura Ein tierischer Detektiv
    Seven | 1995 | crime | Se7en; Sieben; 7
    Heat | 1995 | crime
    Braveheart | 1995 | drama
    Apollo 13 | 1995 | drama
    GoldenEye | 1995 | action | James Bond GoldenEye; 007 GoldenEye
    Jumanji | 1995 | action
    Clueless | 1995 | comedy
    Independence Day | 1996 | scifi
    Trainspotting | 1996 | drama
    Scream | 1996 | horror | Scream 1; Scream Schrei
    Fargo | 1996 | crime
    Mission: Impossible | 1996 | action | Mission Impossible 1
    Space Jam | 1996 | comedy
    From Dusk till Dawn | 1996 | horror
    Titanic | 1997 | drama
    Men in Black | 1997 | scifi | MIB; Men in Black 1
    The Fifth Element | 1997 | scifi | Das fünfte Element
    Good Will Hunting | 1997 | drama
    Face/Off | 1997 | action | Im Körper des Feindes
    Bean | 1997 | comedy | Mr. Bean; Mr. Bean Movie; Bean Der ultimative Katastrophenfilm
    Saving Private Ryan | 1998 | drama | Der Soldat James Ryan
    The Big Lebowski | 1998 | comedy | Big Lebowski
    The Truman Show | 1998 | drama | Truman Show; Die Truman Show
    Armageddon | 1998 | scifi
    American History X | 1998 | drama
    Fear and Loathing in Las Vegas | 1998 | comedy | Fear and Loathing; Angst und Schrecken in Las Vegas
    Run Lola Run | 1998 | crime | Lola rennt
    The Matrix | 1999 | scifi | Matrix 1
    Fight Club | 1999 | drama
    The Sixth Sense | 1999 | horror | Sixth Sense; Der sechste Sinn
    American Pie | 1999 | comedy
    American Beauty | 1999 | drama
    The Green Mile | 1999 | drama
    The Mummy | 1999 | action | Die Mumie
    Star Wars: Episode I – The Phantom Menace | 1999 | scifi | The Phantom Menace; Star Wars 1; Star Wars Episode 1; Star Wars The Phantom Menace; Die dunkle Bedrohung
    The Blair Witch Project | 1999 | horror | Blair Witch
    10 Things I Hate About You | 1999 | comedy | Ten Things I Hate About You; 10 Dinge die ich an dir hasse
    Gladiator | 2000 | action
    Cast Away | 2000 | drama | Verschollen
    Memento | 2000 | crime
    X-Men | 2000 | action
    American Psycho | 2000 | horror
    Snatch | 2000 | crime | Schweine und Diamanten
    Scary Movie | 2000 | comedy | Scary Movie 1
    Final Destination | 2000 | horror | Final Destination 1
    Harry Potter and the Philosopher's Stone | 2001 | scifi | Harry Potter 1; Harry Potter and the Sorcerer's Stone; Harry Potter und der Stein der Weisen; Der Stein der Weisen
    The Lord of the Rings: The Fellowship of the Ring | 2001 | scifi | The Fellowship of the Ring; Lord of the Rings 1; Der Herr der Ringe 1; Die Gefährten; Der Herr der Ringe Die Gefährten; LOTR 1
    Ocean's Eleven | 2001 | crime | Oceans 11
    The Fast and the Furious | 2001 | action | Fast and Furious; Fast and Furious 1
    Donnie Darko | 2001 | scifi
    Pearl Harbor | 2001 | drama
    Amélie | 2001 | comedy | Die fabelhafte Welt der Amélie
    A Beautiful Mind | 2001 | drama
    Manitou's Shoe | 2001 | comedy | Der Schuh des Manitu
    Spider-Man | 2002 | action | Spider-Man 1
    Catch Me If You Can | 2002 | crime
    The Ring | 2002 | horror | Ring
    8 Mile | 2002 | drama | Eight Mile
    The Lord of the Rings: The Two Towers | 2002 | scifi | The Two Towers; Lord of the Rings 2; Der Herr der Ringe 2; Die zwei Türme; Der Herr der Ringe Die zwei Türme; LOTR 2
    Harry Potter and the Chamber of Secrets | 2002 | scifi | Harry Potter 2; Harry Potter und die Kammer des Schreckens; Die Kammer des Schreckens
    City of God | 2002 | crime | Cidade de Deus
    The Lord of the Rings: The Return of the King | 2003 | scifi | The Return of the King; Lord of the Rings 3; Der Herr der Ringe 3; Die Rückkehr des Königs; Der Herr der Ringe Die Rückkehr des Königs; LOTR 3
    Pirates of the Caribbean: The Curse of the Black Pearl | 2003 | action | Pirates of the Caribbean; Pirates of the Caribbean 1; Curse of the Black Pearl; Fluch der Karibik; Fluch der Karibik 1
    Kill Bill: Volume 1 | 2003 | action | Kill Bill; Kill Bill 1
    School of Rock | 2003 | comedy
    Good Bye, Lenin! | 2003 | comedy
    Love Actually | 2003 | comedy | Tatsächlich Liebe
    Mean Girls | 2004 | comedy | Girls Club
    Shaun of the Dead | 2004 | comedy
    The Notebook | 2004 | drama | Wie ein einziger Tag
    Saw | 2004 | horror | Saw 1
    The Butterfly Effect | 2004 | scifi | Butterfly Effect
    Downfall | 2004 | drama | Der Untergang
    I, Robot | 2004 | scifi
    The Day After Tomorrow | 2004 | scifi
    White Chicks | 2004 | comedy
    Troy | 2004 | action | Troja
    Eternal Sunshine of the Spotless Mind | 2004 | drama | Eternal Sunshine; Vergiss mein nicht
    Harry Potter and the Prisoner of Azkaban | 2004 | scifi | Harry Potter 3; Harry Potter und der Gefangene von Askaban; Der Gefangene von Askaban
    Sin City | 2005 | crime
    Batman Begins | 2005 | action
    Mr. & Mrs. Smith | 2005 | action
    V for Vendetta | 2005 | scifi | V wie Vendetta
    Charlie and the Chocolate Factory | 2005 | comedy | Charlie und die Schokoladenfabrik; @Charlie and the Chocolate Factory (film)
    The 40-Year-Old Virgin | 2005 | comedy | 40 Year Old Virgin; Forty Year Old Virgin; Jungfrau 40 männlich sucht
    300 | 2006 | action | Three Hundred
    Casino Royale | 2006 | action | James Bond Casino Royale
    The Departed | 2006 | crime | Departed Unter Feinden
    Borat | 2006 | comedy
    The Devil Wears Prada | 2006 | comedy | Der Teufel trägt Prada
    Little Miss Sunshine | 2006 | comedy
    Pan's Labyrinth | 2006 | scifi | Pans Labyrinth
    The Prestige | 2006 | scifi | Prestige Die Meister der Magie
    The Pursuit of Happyness | 2006 | drama | The Pursuit of Happiness; Das Streben nach Glück
    Night at the Museum | 2006 | comedy | Nachts im Museum
    Transformers | 2007 | scifi
    I Am Legend | 2007 | horror
    Superbad | 2007 | comedy
    Hot Fuzz | 2007 | comedy
    No Country for Old Men | 2007 | crime
    There Will Be Blood | 2007 | drama
    Juno | 2007 | comedy
    The Simpsons Movie | 2007 | comedy | The Simpsons; Die Simpsons; Die Simpsons Der Film
    The Dark Knight | 2008 | action
    Iron Man | 2008 | action | Iron Man 1
    Twilight | 2008 | drama | Bis(s) zum Morgengrauen; Twilight 1
    Slumdog Millionaire | 2008 | drama | Slumdog Millionär
    Mamma Mia! | 2008 | comedy
    Taken | 2008 | action | 96 Hours; Taken 1
    Tropic Thunder | 2008 | comedy
    Step Brothers | 2008 | comedy | Stiefbrüder
    Hancock | 2008 | action
    Avatar | 2009 | scifi | Avatar 1; Avatar Aufbruch nach Pandora
    Inglourious Basterds | 2009 | drama | Inglorious Bastards
    The Hangover | 2009 | comedy | Hangover 1
    District 9 | 2009 | scifi
    2012 | 2009 | scifi
    Zombieland | 2009 | comedy
    Sherlock Holmes | 2009 | crime
    Inception | 2010 | scifi
    Shutter Island | 2010 | crime
    The Social Network | 2010 | drama | Social Network
    Black Swan | 2010 | horror
    Alice in Wonderland | 2010 | scifi | Alice im Wunderland
    Kick-Ass | 2010 | action
    Scott Pilgrim vs. the World | 2010 | comedy | Scott Pilgrim; Scott Pilgrim gegen den Rest der Welt
    The Expendables | 2010 | action | Expendables 1
    Drive | 2011 | crime
    The Intouchables | 2011 | comedy | Ziemlich beste Freunde; Intouchables
    Thor | 2011 | action
    Bridesmaids | 2011 | comedy | Brautalarm
    The Wolf of Wall Street | 2013 | comedy | Wolf of Wall Street
    The Avengers | 2012 | action | Avengers 1; Marvel's The Avengers
    The Hunger Games | 2012 | scifi | Hunger Games 1; Die Tribute von Panem; Tribute von Panem; Panem
    Django Unchained | 2012 | action | Django
    Skyfall | 2012 | action | James Bond Skyfall
    Life of Pi | 2012 | drama | Life of Pi Schiffbruch mit Tiger; Schiffbruch mit Tiger
    Ted | 2012 | comedy
    The Dark Knight Rises | 2012 | action
    The Hobbit: An Unexpected Journey | 2012 | scifi | The Hobbit; Hobbit 1; An Unexpected Journey; Der Hobbit; Eine unerwartete Reise; Der Hobbit Eine unerwartete Reise
    Gravity | 2013 | scifi
    World War Z | 2013 | horror
    The Conjuring | 2013 | horror | Conjuring 1; Conjuring Die Heimsuchung
    Pacific Rim | 2013 | scifi
    The Great Gatsby | 2013 | drama | Great Gatsby; Der große Gatsby
    We're the Millers | 2013 | comedy | Wir sind die Millers
    Now You See Me | 2013 | crime | Die Unfassbaren
    Suck Me Shakespeer | 2013 | comedy | Fack ju Göhte; Fuck you Goethe; Fack ju Göhte 1
    Interstellar | 2014 | scifi
    Guardians of the Galaxy | 2014 | scifi | Guardians of the Galaxy 1
    John Wick | 2014 | action | John Wick 1
    Gone Girl | 2014 | crime | Gone Girl Das perfekte Opfer
    Whiplash | 2014 | drama
    Kingsman: The Secret Service | 2014 | action | Kingsman; Kingsman 1; The Secret Service
    The Grand Budapest Hotel | 2014 | comedy | Grand Budapest Hotel
    Edge of Tomorrow | 2014 | scifi | Live Die Repeat
    Lucy | 2014 | scifi
    The Maze Runner | 2014 | scifi | Maze Runner 1; Die Auserwählten im Labyrinth
    Mad Max: Fury Road | 2015 | action | Fury Road; Mad Max 4
    The Martian | 2015 | scifi | Der Marsianer; Der Marsianer Rettet Mark Watney
    Jurassic World | 2015 | scifi | Jurassic World 1
    Star Wars: The Force Awakens | 2015 | scifi | The Force Awakens; Star Wars 7; Das Erwachen der Macht; Star Wars Das Erwachen der Macht
    The Revenant | 2015 | drama | The Revenant Der Rückkehrer
    Ant-Man | 2015 | action | Ant-Man 1
    Deadpool | 2016 | action | Deadpool 1
    La La Land | 2016 | drama
    Suicide Squad | 2016 | action
    Doctor Strange | 2016 | action
    Arrival | 2016 | scifi
    Don't Breathe | 2016 | horror
    Rogue One | 2016 | scifi | Rogue One A Star Wars Story; Star Wars Rogue One
    Get Out | 2017 | horror
    It | 2017 | horror | Es; It Chapter One
    Dunkirk | 2017 | drama | Dünkirchen
    Blade Runner 2049 | 2017 | scifi
    Wonder Woman | 2017 | action
    Logan | 2017 | action | Logan The Wolverine
    Baby Driver | 2017 | action
    The Greatest Showman | 2017 | drama | Greatest Showman
    Black Panther | 2018 | action
    Bohemian Rhapsody | 2018 | drama
    A Quiet Place | 2018 | horror | A Quiet Place 1
    Avengers: Infinity War | 2018 | action | Infinity War; Avengers 3
    Venom | 2018 | action | Venom 1
    Ready Player One | 2018 | scifi
    Bird Box | 2018 | horror | Bird Box Schließe deine Augen
    A Star Is Born | 2018 | drama
    Hereditary | 2018 | horror | Hereditary Das Vermächtnis
    Joker | 2019 | crime
    Parasite | 2019 | drama
    Avengers: Endgame | 2019 | action | Endgame; Avengers 4
    Once Upon a Time in Hollywood | 2019 | comedy
    1917 | 2019 | drama
    Knives Out | 2019 | crime | Knives Out Mord ist Familiensache
    Midsommar | 2019 | horror
    Us | 2019 | horror | Wir
    Tenet | 2020 | scifi
    Sonic the Hedgehog | 2020 | comedy | Sonic; Sonic 1
    Dune | 2021 | scifi | Dune 1; Dune Part One
    Spider-Man: No Way Home | 2021 | action | No Way Home; Spider-Man 3
    No Time to Die | 2021 | action | Keine Zeit zu sterben; James Bond No Time to Die
    Don't Look Up | 2021 | comedy
    Free Guy | 2021 | comedy
    Top Gun: Maverick | 2022 | action | Top Gun 2; Maverick
    Everything Everywhere All at Once | 2022 | scifi
    The Batman | 2022 | action
    Avatar: The Way of Water | 2022 | scifi | Avatar 2; The Way of Water
    Bullet Train | 2022 | action
    Nope | 2022 | horror
    M3GAN | 2022 | horror | Megan
    All Quiet on the Western Front | 2022 | drama | Im Westen nichts Neues
    The Menu | 2022 | horror
    Smile | 2022 | horror | Smile 1; Smile Siehst du es auch
    Oppenheimer | 2023 | drama
    Barbie | 2023 | comedy
    Five Nights at Freddy's | 2023 | horror | FNAF
    Wonka | 2023 | comedy
    John Wick: Chapter 4 | 2023 | action | John Wick 4; John Wick Kapitel 4
    Dune: Part Two | 2024 | scifi | Dune 2; Dune Teil 2
    Deadpool & Wolverine | 2024 | action | Deadpool 3
    Gladiator II | 2024 | action | Gladiator 2
    Challengers | 2024 | drama | Challengers Rivalen
    Wicked | 2024 | drama | Wicked Part One; Wicked 1
    Alien: Romulus | 2024 | horror | Romulus
    The Substance | 2024 | horror | Substance
    A Minecraft Movie | 2025 | comedy | Minecraft; Minecraft Movie; Ein Minecraft Film; Der Minecraft Film
    Sinners | 2025 | horror | Blood and Sinners
    F1 | 2025 | action | F1 The Movie; Formula 1`,
  animated: `
    Snow White and the Seven Dwarfs | 1937 | scifi | Snow White; Schneewittchen; Schneewittchen und die sieben Zwerge
    Bambi | 1942 | drama
    Cinderella | 1950 | drama | Aschenputtel
    Alice in Wonderland | 1951 | scifi | Alice im Wunderland
    Peter Pan | 1953 | scifi
    Lady and the Tramp | 1955 | drama | Susi und Strolch
    Sleeping Beauty | 1959 | scifi | Dornröschen
    One Hundred and One Dalmatians | 1961 | comedy | 101 Dalmatians; 101 Dalmatiner
    The Jungle Book | 1967 | comedy | Das Dschungelbuch; Dschungelbuch
    The Aristocats | 1970 | comedy | Aristocats
    The Little Mermaid | 1989 | drama | Arielle; Arielle die Meerjungfrau
    Beauty and the Beast | 1991 | drama | Die Schöne und das Biest
    Aladdin | 1992 | comedy | @Aladdin (1992 Disney film)
    The Nightmare Before Christmas | 1993 | horror | Nightmare Before Christmas
    The Lion King | 1994 | drama | Der König der Löwen; König der Löwen
    Toy Story | 1995 | comedy | Toy Story 1
    Pocahontas | 1995 | drama
    The Hunchback of Notre Dame | 1996 | drama | Der Glöckner von Notre Dame
    Hercules | 1997 | comedy
    Anastasia | 1997 | drama
    Mulan | 1998 | action
    A Bug's Life | 1998 | comedy | Das große Krabbeln
    The Prince of Egypt | 1998 | drama | Der Prinz von Ägypten
    Tarzan | 1999 | action
    The Iron Giant | 1999 | scifi | Iron Giant; Der Gigant aus dem All
    Chicken Run | 2000 | comedy | Hennen rennen
    The Emperor's New Groove | 2000 | comedy | Emperor's New Groove; Ein Königreich für ein Lama
    Shrek | 2001 | comedy | Shrek 1; Shrek Der tollkühne Held
    Ice Age | 2002 | comedy | Ice Age 1
    Monsters, Inc. | 2001 | comedy | Monsters Inc; Die Monster AG; Monster AG
    Lilo & Stitch | 2002 | scifi | Stitch
    Finding Nemo | 2003 | comedy | Findet Nemo; Nemo
    Brother Bear | 2003 | drama | Bärenbrüder
    The Incredibles | 2004 | action | Incredibles 1; Die Unglaublichen
    Shrek 2 | 2004 | comedy | Shrek 2 Der tollkühne Held kehrt zurück
    The Polar Express | 2004 | scifi | Polar Express; Der Polarexpress
    Madagascar | 2005 | comedy | Madagascar 1
    Corpse Bride | 2005 | horror | Hochzeit mit einer Leiche
    Cars | 2006 | comedy | Cars 1
    Happy Feet | 2006 | comedy
    Over the Hedge | 2006 | comedy | Ab durch die Hecke
    Ratatouille | 2007 | comedy
    Bee Movie | 2007 | comedy | Das Honigkomplott
    WALL-E | 2008 | scifi
    Kung Fu Panda | 2008 | action | Kung Fu Panda 1
    Bolt | 2008 | comedy
    Up | 2009 | comedy | Oben
    Coraline | 2009 | horror
    Cloudy with a Chance of Meatballs | 2009 | comedy | Wolkig mit Aussicht auf Fleischbällchen
    Fantastic Mr. Fox | 2009 | comedy | Der fantastische Mr. Fox
    How to Train Your Dragon | 2010 | scifi | Drachenzähmen leicht gemacht; How to Train Your Dragon 1
    Toy Story 3 | 2010 | comedy
    Despicable Me | 2010 | comedy | Ich Einfach unverbesserlich; Einfach unverbesserlich; Despicable Me 1
    Tangled | 2010 | comedy | Rapunzel; Rapunzel Neu verföhnt
    Megamind | 2010 | comedy
    Rio | 2011 | comedy
    Rango | 2011 | comedy
    Cars 2 | 2011 | comedy
    Wreck-It Ralph | 2012 | comedy | Ralph reichts
    Brave | 2012 | scifi | Merida; Merida Legende der Highlands
    Hotel Transylvania | 2012 | comedy | Hotel Transsilvanien
    Frozen | 2013 | scifi | Die Eiskönigin; Frozen 1; Die Eiskönigin Völlig unverfroren
    The Croods | 2013 | comedy | Die Croods
    Monsters University | 2013 | comedy | Die Monster Uni; Die Monster Universität
    The Lego Movie | 2014 | comedy | Lego Movie
    Big Hero 6 | 2014 | action | Baymax; Riesiges Robowabohu
    Inside Out | 2015 | comedy | Alles steht Kopf; Inside Out 1
    Minions | 2015 | comedy | Minions 1
    Zootopia | 2016 | comedy | Zoomania; Zootropolis
    Moana | 2016 | action | Vaiana
    Sing | 2016 | comedy | Sing 1; @Sing (2016 American film)
    The Secret Life of Pets | 2016 | comedy | Pets
    Finding Dory | 2016 | comedy | Findet Dorie; Findet Dory
    Trolls | 2016 | comedy | Trolls 1
    Sausage Party | 2016 | comedy | Sausage Party Es geht um die Wurst
    Coco | 2017 | drama
    The Boss Baby | 2017 | comedy | Boss Baby
    Spider-Man: Into the Spider-Verse | 2018 | action | Into the Spider-Verse; Spider-Verse; Spider-Man A New Universe
    Frozen 2 | 2019 | scifi | Frozen II; Die Eiskönigin 2
    Klaus | 2019 | comedy
    Soul | 2020 | drama
    Onward | 2020 | scifi | Onward Keine halben Sachen
    Encanto | 2021 | drama
    Luca | 2021 | comedy
    Turning Red | 2022 | comedy | Rot
    Puss in Boots: The Last Wish | 2022 | action | Puss in Boots 2; The Last Wish; Der gestiefelte Kater; Der gestiefelte Kater 2; Der letzte Wunsch
    The Super Mario Bros. Movie | 2023 | comedy | Super Mario Bros; Super Mario; Super Mario Movie; Der Super Mario Bros. Film
    Elemental | 2023 | drama
    Spider-Man: Across the Spider-Verse | 2023 | action | Across the Spider-Verse
    Inside Out 2 | 2024 | comedy | Alles steht Kopf 2
    The Wild Robot | 2024 | scifi | Wild Robot; Der wilde Roboter
    Flow | 2024 | action
    KPop Demon Hunters | 2025 | action`,
  series: `
    The X-Files | 1993 | scifi | Akte X; X-Files
    Friends | 1994 | comedy
    ER | 1994 | drama | Emergency Room
    Buffy the Vampire Slayer | 1997 | horror | Buffy; Buffy im Bann der Dämonen
    Sex and the City | 1998 | comedy
    Charmed | 1998 | scifi | Zauberhafte Hexen
    The King of Queens | 1998 | comedy | King of Queens
    The Sopranos | 1999 | crime | Die Sopranos
    Malcolm in the Middle | 2000 | comedy | Malcolm mittendrin
    Gilmore Girls | 2000 | drama
    CSI: Crime Scene Investigation | 2000 | crime | CSI; CSI Las Vegas; CSI Vegas; CSI Den Tätern auf der Spur
    Scrubs | 2001 | comedy | Scrubs Die Anfänger
    24 | 2001 | action | Twenty Four
    Band of Brothers | 2001 | drama | Band of Brothers Wir waren wie Brüder
    The Wire | 2002 | crime
    Firefly | 2002 | scifi
    NCIS | 2003 | crime | Navy CIS
    Two and a Half Men | 2003 | comedy
    Lost | 2004 | drama
    Desperate Housewives | 2004 | drama
    House | 2004 | drama | Dr. House; House MD
    Prison Break | 2005 | crime
    How I Met Your Mother | 2005 | comedy | HIMYM
    Grey's Anatomy | 2005 | drama | Grey's Anatomy Die jungen Ärzte
    The Office | 2005 | comedy | The Office US; Das Büro
    Supernatural | 2005 | horror
    It's Always Sunny in Philadelphia | 2005 | comedy | Always Sunny; It's Always Sunny
    Doctor Who | 2005 | scifi | Dr. Who
    Bones | 2005 | crime | Bones Die Knochenjägerin
    Dexter | 2006 | crime
    Hannah Montana | 2006 | comedy
    The Big Bang Theory | 2007 | comedy | Big Bang Theory; TBBT
    Gossip Girl | 2007 | drama
    Mad Men | 2007 | drama
    iCarly | 2007 | comedy
    Skins | 2007 | drama | Skins Hautnah
    Breaking Bad | 2008 | crime
    Sons of Anarchy | 2008 | crime
    The Mentalist | 2008 | crime | Mentalist
    True Blood | 2008 | horror
    Modern Family | 2009 | comedy
    The Vampire Diaries | 2009 | horror | Vampire Diaries
    Community | 2009 | comedy
    Parks and Recreation | 2009 | comedy | Parks and Rec
    Glee | 2009 | comedy
    The Walking Dead | 2010 | horror | Walking Dead; TWD
    Sherlock | 2010 | crime
    Pretty Little Liars | 2010 | crime | PLL
    Game of Thrones | 2011 | scifi | GOT
    Black Mirror | 2011 | scifi
    Suits | 2011 | drama
    New Girl | 2011 | comedy
    American Horror Story | 2011 | horror | AHS
    Shameless | 2011 | comedy | Shameless US
    Teen Wolf | 2011 | horror
    2 Broke Girls | 2011 | comedy | Two Broke Girls
    Once Upon a Time | 2011 | scifi | Once Upon a Time Es war einmal
    Homeland | 2011 | crime
    Arrow | 2012 | action
    Brooklyn Nine-Nine | 2013 | comedy | Brooklyn 99; B99
    Peaky Blinders | 2013 | crime | Peaky Blinders Gangs of Birmingham
    House of Cards | 2013 | drama
    Orange Is the New Black | 2013 | drama | OITNB
    Vikings | 2013 | action
    The 100 | 2014 | scifi | The Hundred
    True Detective | 2014 | crime
    Fargo | 2014 | crime
    The Flash | 2014 | action | Flash
    How to Get Away with Murder | 2014 | crime
    Gotham | 2014 | crime
    Better Call Saul | 2015 | crime
    Narcos | 2015 | crime
    Mr. Robot | 2015 | crime
    Daredevil | 2015 | action | Marvel's Daredevil
    Sense8 | 2015 | scifi
    Stranger Things | 2016 | horror
    Westworld | 2016 | scifi
    The Crown | 2016 | drama
    Lucifer | 2016 | crime
    This Is Us | 2016 | drama
    The Good Place | 2016 | comedy | Good Place
    Fleabag | 2016 | comedy
    Money Heist | 2017 | crime | La Casa de Papel; Haus des Geldes
    Dark | 2017 | scifi
    The Handmaid's Tale | 2017 | drama | Handmaid's Tale; Der Report der Magd
    13 Reasons Why | 2017 | drama | Tote Mädchen lügen nicht; Thirteen Reasons Why
    Riverdale | 2017 | crime
    Ozark | 2017 | crime
    Mindhunter | 2017 | crime
    Babylon Berlin | 2017 | crime
    Young Sheldon | 2017 | comedy
    Killing Eve | 2018 | crime
    Elite | 2018 | crime | Élite
    Cobra Kai | 2018 | action
    You | 2018 | crime | You Du wirst mich lieben
    The Haunting of Hill House | 2018 | horror | Haunting of Hill House; Spuk in Hill House
    How to Sell Drugs Online (Fast) | 2019 | crime | How to Sell Drugs Online Fast
    The Mandalorian | 2019 | scifi | Mandalorian; Star Wars The Mandalorian
    The Witcher | 2019 | scifi | Witcher
    Chernobyl | 2019 | drama | Tschernobyl
    The Boys | 2019 | action
    Euphoria | 2019 | drama
    Sex Education | 2019 | comedy
    The Umbrella Academy | 2019 | scifi | Umbrella Academy
    Bridgerton | 2020 | drama
    The Queen's Gambit | 2020 | drama | Queen's Gambit; Das Damengambit
    Emily in Paris | 2020 | comedy
    Ted Lasso | 2020 | comedy
    Alice in Borderland | 2020 | scifi
    Outer Banks | 2020 | action
    Squid Game | 2021 | drama
    WandaVision | 2021 | scifi
    Loki | 2021 | scifi
    Lupin | 2021 | crime
    Only Murders in the Building | 2021 | comedy
    Ginny & Georgia | 2021 | drama
    Wednesday | 2022 | horror
    House of the Dragon | 2022 | scifi
    Severance | 2022 | scifi
    The Bear | 2022 | drama | The Bear King of the Kitchen
    Heartstopper | 2022 | drama
    The Lord of the Rings: The Rings of Power | 2022 | scifi | The Rings of Power; Die Ringe der Macht
    Andor | 2022 | scifi | Star Wars Andor
    Dahmer – Monster: The Jeffrey Dahmer Story | 2022 | crime | Dahmer; Monster The Jeffrey Dahmer Story; Jeffrey Dahmer
    The Last of Us | 2023 | horror | Last of Us; TLOU
    One Piece | 2023 | action | @One Piece
    Beef | 2023 | comedy
    Fallout | 2024 | scifi
    Shōgun | 2024 | drama | Shogun
    Baby Reindeer | 2024 | drama | Rentierbaby
    The Penguin | 2024 | crime | Der Pinguin
    Adolescence | 2025 | crime`,
  cartoons: `
    The Flintstones | 1960 | comedy | Flintstones; Familie Feuerstein; Die Familie Feuerstein; Fred Feuerstein
    The Simpsons | 1989 | comedy | Die Simpsons
    Beavis and Butt-Head | 1993 | comedy
    Pinky and the Brain | 1995 | comedy | Pinky und der Brain
    Dexter's Laboratory | 1996 | scifi | Dexter's Lab; Dexters Labor
    South Park | 1997 | comedy
    The Powerpuff Girls | 1998 | action | Powerpuff Girls
    Family Guy | 1999 | comedy
    Futurama | 1999 | scifi
    SpongeBob SquarePants | 1999 | comedy | SpongeBob; SpongeBob Schwammkopf
    Ed, Edd n Eddy | 1999 | comedy | Ed Edd and Eddy
    Courage the Cowardly Dog | 1999 | horror | Courage; Courage der feige Hund
    The Fairly OddParents | 2001 | comedy | Fairly Odd Parents; Cosmo und Wanda; Cosmo & Wanda Wenn Elfen helfen
    Kim Possible | 2002 | action
    Teen Titans | 2003 | action
    Avatar: The Last Airbender | 2005 | action | The Last Airbender; Der Herr der Elemente; Avatar Der Herr der Elemente; Avatar
    American Dad! | 2005 | comedy
    Ben 10 | 2005 | action
    Phineas and Ferb | 2007 | comedy | Phineas und Ferb
    Star Wars: The Clone Wars | 2008 | scifi | The Clone Wars; Clone Wars
    Archer | 2009 | comedy
    Adventure Time | 2010 | comedy | Adventure Time Abenteuerzeit mit Finn und Jake
    Regular Show | 2010 | comedy | Regular Show Völlig abgedreht
    The Amazing World of Gumball | 2011 | comedy | Gumball; Die fantastische Welt von Gumball
    Bob's Burgers | 2011 | comedy
    Gravity Falls | 2012 | scifi | Willkommen in Gravity Falls
    The Legend of Korra | 2012 | action | Legend of Korra; Korra; Die Legende von Korra
    Rick and Morty | 2013 | scifi
    Steven Universe | 2013 | scifi
    BoJack Horseman | 2014 | drama | BoJack
    Miraculous: Tales of Ladybug & Cat Noir | 2015 | action | Miraculous; Miraculous Ladybug; Ladybug and Cat Noir; Miraculous Les aventures de Ladybug et Chat Noir; @Miraculous Ladybug
    F Is for Family | 2015 | comedy
    Big Mouth | 2017 | comedy
    Disenchantment | 2018 | comedy
    Love, Death & Robots | 2019 | scifi
    The Owl House | 2020 | scifi | Willkommen im Haus der Eulen
    Arcane | 2021 | action | Arcane League of Legends
    Invincible | 2021 | action`,
  anime: `
    My Neighbor Totoro | 1988 | scifi | Totoro; Mein Nachbar Totoro; Tonari no Totoro
    Akira | 1988 | scifi
    Kiki's Delivery Service | 1989 | scifi | Kikis kleiner Lieferservice; Majo no Takkyubin
    Dragon Ball | 1986 | action | Dragonball
    Dragon Ball Z | 1989 | action | DBZ; Dragonball Z
    Sailor Moon | 1992 | action | Bishoujo Senshi Sailor Moon; Pretty Guardian Sailor Moon; @Bishoujo Senshi Sailor Moon
    Neon Genesis Evangelion | 1995 | scifi | Evangelion; NGE; Shinseiki Evangelion
    Ghost in the Shell | 1995 | scifi | Koukaku Kidoutai
    Detective Conan | 1996 | crime | Case Closed; Detektiv Conan; Meitantei Conan; @Meitantei Conan
    Pokémon | 1997 | action | Pokemon; Pocket Monsters; @Pocket Monsters
    Princess Mononoke | 1997 | action | Prinzessin Mononoke; Mononoke Hime
    Cowboy Bebop | 1998 | scifi
    One Piece | 1999 | action
    Digimon | 1999 | action | Digimon Adventure; @Digimon Adventure
    Yu-Gi-Oh! | 2000 | action | Yugioh; Yu-Gi-Oh Duel Monsters; @Yu☆Gi☆Oh! Duel Monsters
    Spirited Away | 2001 | scifi | Chihiros Reise ins Zauberland; Sen to Chihiro no Kamikakushi
    Naruto | 2002 | action
    Fullmetal Alchemist: Brotherhood | 2009 | action | Fullmetal Alchemist; FMAB; FMA; Hagane no Renkinjutsushi
    Howl's Moving Castle | 2004 | scifi | Das wandelnde Schloss; Howl no Ugoku Shiro
    Bleach | 2004 | action
    Code Geass | 2006 | scifi | Code Geass Lelouch of the Rebellion; @Code Geass: Lelouch of the Rebellion
    Death Note | 2006 | crime
    Ouran High School Host Club | 2006 | comedy | Ouran; Ouran Koukou Host Club
    Naruto Shippuden | 2007 | action | Naruto Shippuuden
    Gurren Lagann | 2007 | scifi | Tengen Toppa Gurren Lagann
    Ponyo | 2008 | scifi | Ponyo Das große Abenteuer am Meer; Gake no Ue no Ponyo
    Soul Eater | 2008 | action
    Fairy Tail | 2009 | action
    Angel Beats! | 2010 | drama
    Hunter x Hunter | 2011 | action | Hunter Hunter; HxH; @Hunter x Hunter (2011)
    Steins;Gate | 2011 | scifi
    Puella Magi Madoka Magica | 2011 | drama | Madoka Magica; Mahou Shoujo Madoka Magica
    Blue Exorcist | 2011 | action | Ao no Exorcist
    Sword Art Online | 2012 | scifi | SAO
    JoJo's Bizarre Adventure | 2012 | action | JoJo; JoJos; JoJo no Kimyou na Bouken
    Psycho-Pass | 2012 | crime
    Kuroko's Basketball | 2012 | action | Kuroko no Basket
    Attack on Titan | 2013 | action | Shingeki no Kyojin; AOT; SNK
    Haikyu!! | 2014 | action | Haikyuu; @Haikyuu!!
    Tokyo Ghoul | 2014 | horror
    Your Lie in April | 2014 | drama | Sekunden in Moll; Shigatsu wa Kimi no Uso
    No Game No Life | 2014 | comedy | NGNL
    Noragami | 2014 | action
    Akame ga Kill! | 2014 | action
    The Seven Deadly Sins | 2014 | action | Seven Deadly Sins; Nanatsu no Taizai
    Parasyte | 2014 | horror | Parasyte the Maxim; Kiseijuu; @Parasyte -the maxim-
    One-Punch Man | 2015 | action | OPM
    Assassination Classroom | 2015 | comedy | Ansatsu Kyoushitsu
    Food Wars! | 2015 | comedy | Shokugeki no Soma; @Shokugeki no Souma
    Overlord | 2015 | scifi
    My Hero Academia | 2016 | action | MHA; BNHA; Boku no Hero Academia
    Re:Zero | 2016 | scifi | Re:Zero Starting Life in Another World; Re Zero kara Hajimeru Isekai Seikatsu; @Re:ZERO -Starting Life in Another World-
    KonoSuba | 2016 | comedy | Konosuba God's Blessing on This Wonderful World; @Kono Subarashii Sekai ni Shukufuku wo!
    Mob Psycho 100 | 2016 | action | Mob Psycho
    Your Name. | 2016 | drama | Your Name; Kimi no Na wa; Your Name Gestern heute und für immer
    A Silent Voice | 2016 | drama | Koe no Katachi
    Erased | 2016 | crime | Boku dake ga Inai Machi
    Yuri!!! on Ice | 2016 | drama | Yuri on Ice; @Yuri!!! on ICE
    Violet Evergarden | 2018 | drama
    Black Clover | 2017 | action
    Made in Abyss | 2017 | scifi
    Death Parade | 2015 | drama
    Demon Slayer | 2019 | action | Demon Slayer Kimetsu no Yaiba; Kimetsu no Yaiba; @Demon Slayer: Kimetsu no Yaiba
    The Promised Neverland | 2019 | horror | Promised Neverland; Yakusoku no Neverland
    Dr. Stone | 2019 | scifi | Doctor Stone; @Dr. STONE
    Vinland Saga | 2019 | action
    Fire Force | 2019 | action | Enen no Shouboutai
    Kaguya-sama: Love Is War | 2019 | comedy | Kaguya-sama; Love Is War; Kaguya-sama wa Kokurasetai
    Weathering with You | 2019 | drama | Tenki no Ko; Das Mädchen das die Sonne berührte
    Jujutsu Kaisen | 2020 | action | JJK
    Horimiya | 2021 | drama
    Tokyo Revengers | 2021 | action
    Chainsaw Man | 2022 | action | CSM
    Spy x Family | 2022 | comedy | Spy Family
    Cyberpunk: Edgerunners | 2022 | scifi | Cyberpunk; Edgerunners
    Blue Lock | 2022 | action
    Bocchi the Rock! | 2022 | comedy | Bocchi
    Hell's Paradise | 2023 | action | Jigokuraku
    Oshi no Ko | 2023 | drama | @[Oshi No Ko]
    Frieren: Beyond Journey's End | 2023 | scifi | Frieren; Sousou no Frieren; Frieren Nach dem Ende der Reise
    The Apothecary Diaries | 2023 | crime | Apothecary Diaries; Kusuriya no Hitorigoto; Die Tagebücher der Apothekerin
    Solo Leveling | 2024 | action | Ore dake Level Up na Ken
    Dandadan | 2024 | scifi | Dan Da Dan
    Kaiju No. 8 | 2024 | action | Kaiju 8; Kaijuu 8 gou`,
};

export type Kind = keyof typeof LISTS;
export const KINDS = Object.keys(LISTS) as Kind[];
export const GENRES = ["action", "comedy", "drama", "crime", "horror", "scifi"] as const;
export type Genre = (typeof GENRES)[number];
/** The first year of each era. It lasts until the next one begins. */
const STARTS = { older: 0, "90s": 1990, "2000s": 2000, "2010s": 2010, "2020s": 2020 };
export type Era = keyof typeof STARTS;
export const ERAS = Object.keys(STARTS) as Era[];
export const eraOf = (year: number): Era => ERAS.findLast((era) => year >= STARTS[era])!;

export type Title = {
  title: string;
  year: number;
  kind: Kind;
  genre: Genre;
  /** Other answers that count: short forms, German and Japanese names. */
  aliases: string[];
  /** The exact name to look the poster up with, if it is not the title. */
  lookup?: string;
};

const parse = (kind: Kind): Title[] => LISTS[kind].trim().split("\n").map((line) => {
  const [title, year, genre, others = ""] = line.split("|").map((part) => part.trim());
  const names = others.split(";").map((name) => name.trim()).filter(Boolean);
  const lookup = names.find((name) => name.startsWith("@"))?.slice(1);
  return {
    title: title!, year: Number(year), kind, genre: genre as Genre,
    aliases: names.filter((name) => !name.startsWith("@")),
    ...(lookup && { lookup }),
  };
});
export const TITLES = Object.fromEntries(KINDS.map((kind) => [kind, parse(kind)])) as Record<Kind, Title[]>;

/** The titles that fit a choice, one list for each kind. Kinds without any are left out. */
export function titlesFor({ kinds, genres, eras }: { kinds: Kind[]; genres: Genre[]; eras: Era[] }): Title[][] {
  return kinds
    .map((kind) => TITLES[kind].filter(({ genre, year }) => genres.includes(genre) && eras.includes(eraOf(year))))
    .filter((list) => list.length);
}
