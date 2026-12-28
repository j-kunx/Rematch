/** The songs, one per line: "Artist | Title | other names that count as well". Several artists are separated by commas. */
const LISTS = {
  older: `
    ABBA | Dancing Queen
    ABBA | Mamma Mia
    ABBA | Waterloo
    Bee Gees | Stayin' Alive
    Bill Withers | Ain't No Sunshine
    Bill Withers | Lovely Day
    Blondie | Heart of Glass
    Bob Marley & The Wailers, Bob Marley | Could You Be Loved
    Bob Marley & The Wailers, Bob Marley | Is This Love
    Boney M. | Rasputin
    Boney M. | Daddy Cool
    Chuck Berry | Johnny B. Goode
    Creedence Clearwater Revival, CCR | Fortunate Son
    Creedence Clearwater Revival, CCR | Have You Ever Seen the Rain
    David Bowie | Heroes
    Deep Purple | Smoke on the Water
    Eagles | Hotel California
    Earth, Wind & Fire | September
    Elton John | Tiny Dancer
    Elton John | Rocket Man
    Elvis Presley | Jailhouse Rock
    Elvis Presley | Can't Help Falling in Love
    Fleetwood Mac | Dreams
    Fleetwood Mac | Go Your Own Way
    Frank Sinatra | My Way
    Gloria Gaynor | I Will Survive
    John Denver | Take Me Home, Country Roads | Country Roads
    John Lennon | Imagine
    Led Zeppelin | Stairway to Heaven
    Louis Armstrong | What a Wonderful World
    Lynyrd Skynyrd | Sweet Home Alabama
    Neil Diamond | Sweet Caroline
    Pink Floyd | Another Brick in the Wall | Another Brick in the Wall Part 2
    Queen | Bohemian Rhapsody
    Queen | Don't Stop Me Now
    Queen | We Will Rock You
    Queen | We Are the Champions
    Simon & Garfunkel | The Sound of Silence
    Stevie Wonder | Superstition
    The Beach Boys | Surfin' U.S.A.
    The Beatles | Hey Jude
    The Beatles | Here Comes the Sun
    The Beatles | Let It Be
    The Beatles | Yesterday
    The Jackson 5 | I Want You Back
    The Rolling Stones | Paint It, Black
    The Rolling Stones | (I Can't Get No) Satisfaction
    Village People | Y.M.C.A.`,
  "80s": `
    a-ha | Take On Me
    AC/DC | Back in Black
    AC/DC | You Shook Me All Night Long
    Alphaville | Forever Young
    Alphaville | Big in Japan
    Billy Joel | Uptown Girl
    Bon Jovi | Livin' on a Prayer
    Bon Jovi | You Give Love a Bad Name
    Bonnie Tyler | Total Eclipse of the Heart
    Bruce Springsteen | Dancing in the Dark
    Bryan Adams | Summer of '69
    Cyndi Lauper | Girls Just Want to Have Fun
    Cyndi Lauper | Time After Time
    Depeche Mode | Just Can't Get Enough
    Dire Straits | Money for Nothing
    Duran Duran | Hungry Like the Wolf
    Eurythmics | Sweet Dreams (Are Made of This)
    Europe | The Final Countdown
    Foreigner | I Want to Know What Love Is
    George Michael | Careless Whisper
    Guns N' Roses | Sweet Child O' Mine
    Guns N' Roses | Paradise City
    Irene Cara | Flashdance... What a Feeling | What a Feeling, Flashdance
    Joan Jett & the Blackhearts, Joan Jett | I Love Rock 'n' Roll
    Journey | Don't Stop Believin'
    Kate Bush | Running Up That Hill (A Deal with God)
    Kenny Loggins | Footloose
    Kenny Loggins | Danger Zone
    Laura Branigan | Self Control
    Madonna | Like a Prayer
    Madonna | Material Girl
    Michael Jackson | Billie Jean
    Michael Jackson | Beat It
    Michael Jackson | Thriller
    Michael Jackson | Smooth Criminal
    Modern Talking | You're My Heart, You're My Soul
    Phil Collins | In the Air Tonight
    Prince | Purple Rain
    Prince | Kiss
    Queen | I Want to Break Free
    Ray Parker Jr. | Ghostbusters
    Rick Astley | Never Gonna Give You Up
    Simple Minds | Don't You (Forget About Me)
    Soft Cell | Tainted Love
    Survivor | Eye of the Tiger
    Talking Heads | Once in a Lifetime
    Tears for Fears | Everybody Wants to Rule the World
    Tears for Fears | Shout
    The Bangles | Walk Like an Egyptian
    The Police | Every Breath You Take
    Tina Turner | What's Love Got to Do with It
    Toto | Africa
    U2 | With or Without You
    Van Halen | Jump
    Wham! | Last Christmas
    Wham! | Wake Me Up Before You Go-Go
    Whitney Houston | I Wanna Dance with Somebody (Who Loves Me)`,
  "90s": `
    2 Unlimited | No Limit
    2Pac | California Love
    Ace of Base | All That She Wants
    Ace of Base | The Sign
    Alanis Morissette | Ironic
    Aqua | Barbie Girl
    Backstreet Boys | I Want It That Way
    Backstreet Boys | Everybody (Backstreet's Back)
    Beastie Boys | Sabotage
    Britney Spears | ...Baby One More Time
    Céline Dion | My Heart Will Go On
    Cher | Believe
    Coolio | Gangsta's Paradise
    Corona | The Rhythm of the Night
    Culture Beat | Mr. Vain
    Dr. Alban | It's My Life
    Dr. Dre | Still D.R.E.
    Eiffel 65 | Blue (Da Ba Dee)
    Eminem | My Name Is
    Fool's Garden | Lemon Tree
    Goo Goo Dolls | Iris
    Green Day | Basket Case
    Haddaway | What Is Love
    House of Pain | Jump Around
    La Bouche | Be My Lover
    Lou Bega | Mambo No. 5 (A Little Bit of...)
    Los del Río | Macarena
    Mariah Carey | All I Want for Christmas Is You
    MC Hammer | U Can't Touch This
    Metallica | Nothing Else Matters
    Metallica | Enter Sandman
    Natalie Imbruglia | Torn
    Nirvana | Smells Like Teen Spirit
    Nirvana | Come as You Are
    No Doubt | Don't Speak
    Oasis | Wonderwall
    Oasis | Don't Look Back in Anger
    R.E.M. | Losing My Religion
    Radiohead | Creep
    Red Hot Chili Peppers | Under the Bridge
    Ricky Martin | Livin' la Vida Loca
    Robbie Williams | Angels
    Robin S | Show Me Love
    Scatman John | Scatman (Ski-Ba-Bop-Ba-Dop-Bop)
    Shania Twain | Man! I Feel Like a Woman!
    Sinéad O'Connor | Nothing Compares 2 U
    SNAP! | Rhythm Is a Dancer
    Spice Girls | Wannabe
    TLC | No Scrubs
    The Cranberries | Zombie
    The Offspring | Pretty Fly (For a White Guy)
    The Verve | Bitter Sweet Symphony
    Vanilla Ice | Ice Ice Baby
    Vengaboys | Boom, Boom, Boom, Boom!!
    Vengaboys | We're Going to Ibiza
    Will Smith | Gettin' Jiggy Wit It`,
  "2000s": `
    50 Cent | In Da Club
    Alicia Keys | If I Ain't Got You
    Amy Winehouse | Back to Black
    Amy Winehouse | Rehab
    Avril Lavigne | Complicated
    Avril Lavigne | Sk8er Boi
    Beyoncé | Crazy in Love
    Beyoncé | Single Ladies (Put a Ring on It)
    Beyoncé | Halo
    Black Eyed Peas, The Black Eyed Peas | I Gotta Feeling
    Black Eyed Peas, The Black Eyed Peas | Where Is the Love?
    Britney Spears | Toxic
    Britney Spears | Oops!... I Did It Again
    Christina Aguilera | Beautiful
    Coldplay | Viva la Vida
    Coldplay | Yellow
    Coldplay | Clocks
    Crazy Frog | Axel F
    Crazy Town | Butterfly
    Daft Punk | One More Time
    Daft Punk | Harder, Better, Faster, Stronger
    Destiny's Child | Survivor
    Eminem | Lose Yourself
    Eminem | The Real Slim Shady
    Eminem | Without Me
    Evanescence | Bring Me to Life
    Fall Out Boy | Sugar, We're Goin Down
    Flo Rida | Low
    Franz Ferdinand | Take Me Out
    Gnarls Barkley | Crazy
    Gorillaz | Feel Good Inc.
    Gorillaz | Clint Eastwood
    Green Day | Boulevard of Broken Dreams
    Gwen Stefani | Hollaback Girl
    James Blunt | You're Beautiful
    Jason Mraz | I'm Yours
    Kanye West | Gold Digger
    Kanye West | Stronger
    Katy Perry | Hot n Cold
    Katy Perry | I Kissed a Girl
    Kelly Clarkson | Since U Been Gone
    Kylie Minogue | Can't Get You Out of My Head
    Lady Gaga | Poker Face
    Lady Gaga | Bad Romance
    Lady Gaga | Just Dance
    Linkin Park | In the End
    Linkin Park | Numb
    Miley Cyrus | Party in the U.S.A.
    My Chemical Romance | Welcome to the Black Parade
    Nelly Furtado | Maneater
    Nelly Furtado | I'm Like a Bird
    Nickelback | How You Remind Me
    O-Zone | Dragostea Din Tei | Numa Numa
    OutKast | Hey Ya!
    P!nk | So What
    P!nk | Get the Party Started
    Rihanna | Umbrella
    Rihanna | Don't Stop the Music
    Robbie Williams | Feel
    Shakira | Hips Don't Lie
    Shakira | Whenever, Wherever
    System of a Down | Chop Suey!
    System of a Down | Toxicity
    t.A.T.u. | All the Things She Said
    Taylor Swift | Love Story
    Taylor Swift | You Belong with Me
    The Killers | Mr. Brightside
    The White Stripes | Seven Nation Army
    Timbaland | Apologize
    Usher | Yeah!
    Vanessa Carlton | A Thousand Miles
    Wheatus | Teenage Dirtbag`,
  "2010s": `
    Adele | Rolling in the Deep
    Adele | Someone Like You
    Adele | Hello
    Alan Walker | Faded
    Arctic Monkeys | Do I Wanna Know?
    Ariana Grande | thank u, next
    Ariana Grande | 7 rings
    Avicii | Wake Me Up
    Avicii | Levels
    Avicii | Hey Brother
    Billie Eilish | bad guy
    Bruno Mars | Just the Way You Are
    Bruno Mars | Locked Out of Heaven
    Bruno Mars | Grenade
    Calvin Harris | Summer
    Camila Cabello | Havana
    Carly Rae Jepsen | Call Me Maybe
    Childish Gambino | Redbone
    Clean Bandit | Rather Be
    Daft Punk, Pharrell Williams | Get Lucky
    David Guetta, Sia | Titanium
    Drake | Hotline Bling
    Drake | God's Plan
    Dua Lipa | New Rules
    Ed Sheeran | Shape of You
    Ed Sheeran | Perfect
    Ed Sheeran | Thinking Out Loud
    Ellie Goulding | Love Me Like You Do
    fun. | We Are Young
    George Ezra | Budapest
    Gotye | Somebody That I Used to Know
    Harry Styles | Watermelon Sugar
    Hozier | Take Me to Church
    Icona Pop | I Love It
    Imagine Dragons | Radioactive
    Imagine Dragons | Believer
    Imagine Dragons | Demons
    John Legend | All of Me
    Justin Bieber | Baby
    Justin Bieber | Sorry
    Justin Bieber | Love Yourself
    Justin Timberlake | Can't Stop the Feeling!
    Katy Perry | Firework
    Katy Perry | Roar
    Katy Perry | California Gurls
    Kendrick Lamar | HUMBLE.
    Kesha, Ke$ha | TiK ToK
    Lana Del Rey | Summertime Sadness
    Lewis Capaldi | Someone You Loved
    Lil Nas X | Old Town Road
    Lorde | Royals
    Luis Fonsi, Daddy Yankee | Despacito
    Lukas Graham | 7 Years
    Macklemore & Ryan Lewis, Macklemore, Ryan Lewis | Thrift Shop
    Macklemore & Ryan Lewis, Macklemore, Ryan Lewis | Can't Hold Us
    Major Lazer | Lean On
    Mark Ronson, Bruno Mars | Uptown Funk
    Maroon 5 | Moves Like Jagger
    Maroon 5 | Sugar
    Meghan Trainor | All About That Bass
    Miley Cyrus | Wrecking Ball
    OneRepublic | Counting Stars
    One Direction | What Makes You Beautiful
    Passenger | Let Her Go
    Pharrell Williams | Happy
    Pitbull | Timber
    Post Malone | rockstar
    Post Malone, Swae Lee | Sunflower
    PSY | Gangnam Style
    Rihanna | We Found Love
    Rihanna | Diamonds
    Sam Smith | Stay with Me
    Shawn Mendes | Stitches
    Shawn Mendes, Camila Cabello | Señorita
    Sia | Chandelier
    Sia | Cheap Thrills
    Taylor Swift | Shake It Off
    Taylor Swift | Blank Space
    The Chainsmokers | Closer
    The Lumineers | Ho Hey
    The Weeknd | Can't Feel My Face
    The Weeknd | Starboy
    Tones and I | Dance Monkey
    Twenty One Pilots | Stressed Out
    Twenty One Pilots | Ride
    Vance Joy | Riptide
    Walk the Moon | Shut Up and Dance
    Wiz Khalifa, Charlie Puth | See You Again`,
  "2020s": `
    Artemas | i like the way you kiss me
    Ariana Grande | positions
    Benson Boone | Beautiful Things
    Beyoncé | TEXAS HOLD 'EM
    Beyoncé | CUFF IT
    Billie Eilish | BIRDS OF A FEATHER
    Billie Eilish | What Was I Made For?
    Billie Eilish | Happier Than Ever
    BTS | Dynamite
    BTS | Butter
    Central Cee, Dave | Sprinter
    Chappell Roan | Good Luck, Babe!
    Chappell Roan | Pink Pony Club
    CKay | love nwantiti (ah ah ah)
    David Guetta, Bebe Rexha | I'm Good (Blue)
    Djo | End of Beginning
    Doja Cat | Say So
    Doja Cat | Paint The Town Red
    Dua Lipa | Levitating
    Dua Lipa | Don't Start Now
    Dua Lipa | Houdini
    Ed Sheeran | Bad Habits
    Ed Sheeran | Shivers
    Elton John, Dua Lipa | Cold Heart
    FIFTY FIFTY | Cupid
    Gayle | abcdefu
    Glass Animals | Heat Waves
    Gracie Abrams | That's So True
    Harry Styles | As It Was
    Hozier | Too Sweet
    Joel Corry, MNEK | Head & Heart
    Kendrick Lamar | Not Like Us
    Lady Gaga, Bruno Mars | Die With A Smile
    Lil Nas X | MONTERO (Call Me By Your Name)
    Lil Nas X | INDUSTRY BABY
    Lola Young | Messy
    Måneskin | Beggin'
    Måneskin | I WANNA BE YOUR SLAVE
    Masked Wolf | Astronaut In The Ocean
    Master KG | Jerusalema
    Metro Boomin | Creepin'
    Miley Cyrus | Flowers
    Noah Kahan | Stick Season
    Oliver Tree | Miss You
    Olivia Rodrigo | drivers license
    Olivia Rodrigo | good 4 u
    Olivia Rodrigo | vampire
    OneRepublic | I Ain't Worried
    Rema | Calm Down
    ROSÉ, Bruno Mars | APT.
    Sabrina Carpenter | Espresso
    Sabrina Carpenter | Please Please Please
    SZA | Kill Bill
    Sam Smith, Kim Petras | Unholy
    Shaboozey | A Bar Song (Tipsy)
    Steve Lacy | Bad Habit
    Tate McRae | greedy
    Taylor Swift | Anti-Hero
    Taylor Swift | cardigan
    Taylor Swift | Fortnight
    Teddy Swims | Lose Control
    The Kid LAROI, Justin Bieber | STAY
    The Weeknd | Blinding Lights
    The Weeknd | Save Your Tears
    Tom Odell | Black Friday
    Tyla | Water`,
  german: `
    Andreas Bourani | Auf uns
    AnnenMayKantereit | Pocahontas
    AnnenMayKantereit | Oft gefragt
    Apache 207 | Roller
    Apache 207, Udo Lindenberg | Komet
    Ayliva, Apache 207 | Wunder
    Böhse Onkelz | Auf gute Freunde
    Capital Bra | Cherry Lady
    CRO | Easy
    CRO | Traum
    Culcha Candela | Hamma!
    Deichkind | Remmidemmi (Yippie Yippie Yeah)
    Deichkind | Leider geil
    Die Ärzte | Schrei nach Liebe
    Die Ärzte | Junge
    Die Ärzte | Zu spät
    Die Fantastischen Vier, Fanta 4 | Die da!?!
    Die Fantastischen Vier, Fanta 4 | Zusammen
    Die Toten Hosen | Tage wie diese
    Die Toten Hosen | Hier kommt Alex
    DJ Robin, Schürze | Layla
    Falco | Rock Me Amadeus
    Falco | Der Kommissar
    Geier Sturzflug | Bruttosozialprodukt
    Helene Fischer | Atemlos durch die Nacht | Atemlos
    Herbert Grönemeyer | Männer
    Herbert Grönemeyer | Bochum
    Herbert Grönemeyer | Mensch
    Hubert Kah | Sternenhimmel
    Joris | Herz über Kopf
    Jürgen Drews | Ein Bett im Kornfeld
    Juli | Perfekte Welle
    Kraftklub | Songs für Liam
    LEA | Leiser
    Mark Forster | Chöre
    Marius Müller-Westernhagen, Westernhagen | Freiheit
    Marteria | Lila Wolken
    Marteria | Kids (2 Finger an den Kopf)
    Matthias Reim | Verdammt, ich lieb' Dich
    Max Giesinger | 80 Millionen
    Mickie Krause | Schatzi schenk mir ein Foto
    Nena | 99 Luftballons
    Nena | Irgendwie, irgendwo, irgendwann
    Nina Chuba | Wildberry Lillet
    Peter Fox | Haus am See
    Peter Fox | Schwarz zu blau
    Peter Fox, Inéz | Zukunft Pink
    Peter Schilling | Major Tom (Völlig losgelöst)
    Philipp Poisel | Eiserner Steg
    Rammstein | Du hast
    Rammstein | Sonne
    Rammstein | Engel
    Sarah Connor | Wie schön Du bist
    Seeed | Ding
    Seeed | Augenbling
    Sido | Bilder im Kopf
    Sido, Mark Forster | Au Revoir
    Silbermond | Symphonie
    Spider Murphy Gang | Skandal im Sperrbezirk
    Sportfreunde Stiller | Ein Kompliment
    Sportfreunde Stiller | Applaus, Applaus
    Tim Bendzko | Nur noch kurz die Welt retten
    Trio | Da Da Da
    Udo Jürgens | Griechischer Wein
    Udo Jürgens | Ich war noch niemals in New York
    Udo Lindenberg | Sonderzug nach Pankow
    Wir sind Helden | Denkmal
    Wir sind Helden | Nur ein Wort
    Wolfgang Petry | Wahnsinn
    Xavier Naidoo | Dieser Weg`,
} as const;

export type Pack = keyof typeof LISTS;
export const PACKS = Object.keys(LISTS) as Pack[];
export type Song = { title: string; artists: string[]; aliases: string[] };

// "Earth, Wind & Fire" is one artist, so its comma does not separate two.
const ONE_NAME = /Earth, Wind & Fire/;
const names = (text = "") => (ONE_NAME.test(text) ? [text] : text.split(", ").filter(Boolean));

export const SONGS: Record<Pack, Song[]> = Object.fromEntries(
  Object.entries(LISTS).map(([pack, list]) => [pack, list.trim().split("\n").map((line) => {
    const [artists, title, aliases] = line.trim().split(" | ");
    return { title: title!, artists: names(artists), aliases: names(aliases) };
  })]),
) as Record<Pack, Song[]>;
