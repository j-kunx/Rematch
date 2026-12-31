/** The songs, one per line: "Artist | Title | genre | other names that count as well". Several artists are separated by commas. */
const LISTS = {
  older: `
    ABBA | Dancing Queen | pop
    ABBA | Mamma Mia | pop
    ABBA | Waterloo | pop
    AC/DC | Highway to Hell | rock
    Al Green | Let's Stay Together | soul
    Aretha Franklin | Respect | soul
    Bee Gees | Stayin' Alive | soul
    Ben E. King | Stand by Me | soul
    Bill Withers | Ain't No Sunshine | soul
    Bill Withers | Lovely Day | soul
    Black Sabbath | Paranoid | rock
    Blondie | Heart of Glass | rock
    Bob Dylan | Blowin' in the Wind | country
    Bob Marley & The Wailers, Bob Marley | Could You Be Loved | soul
    Bob Marley & The Wailers, Bob Marley | Is This Love | soul
    Boney M. | Rasputin | soul
    Boney M. | Daddy Cool | soul
    CHIC | Le Freak | soul
    Chuck Berry | Johnny B. Goode | rock
    Creedence Clearwater Revival, CCR | Fortunate Son | rock
    Creedence Clearwater Revival, CCR | Have You Ever Seen the Rain | rock
    David Bowie | Heroes | rock
    Deep Purple | Smoke on the Water | rock
    Dolly Parton | Jolene | country
    Donna Summer | Hot Stuff | soul
    Donna Summer | I Feel Love | dance
    Eagles | Hotel California | rock
    Earth, Wind & Fire | September | soul
    Elton John | Tiny Dancer | rock
    Elton John | Rocket Man | rock
    Elvis Presley | Jailhouse Rock | rock
    Elvis Presley | Can't Help Falling in Love | rock
    Fleetwood Mac | Dreams | rock
    Fleetwood Mac | Go Your Own Way | rock
    Frank Sinatra | My Way | pop
    Glen Campbell | Rhinestone Cowboy | country
    Gloria Gaynor | I Will Survive | soul
    James Brown | I Got You (I Feel Good) | soul | I Feel Good
    John Denver | Take Me Home, Country Roads | country | Country Roads
    John Lennon | Imagine | rock
    Johnny Cash | Ring of Fire | country
    Kenny Rogers | The Gambler | country
    Led Zeppelin | Stairway to Heaven | rock
    Louis Armstrong | What a Wonderful World | soul
    Lynyrd Skynyrd | Sweet Home Alabama | rock
    Marvin Gaye | Ain't No Mountain High Enough | soul
    Marvin Gaye | I Heard It Through the Grapevine | soul
    Neil Diamond | Sweet Caroline | pop
    Otis Redding | (Sittin' On) The Dock of the Bay | soul
    Pink Floyd | Another Brick in the Wall | rock | Another Brick in the Wall Part 2
    Queen | Bohemian Rhapsody | rock
    Queen | Don't Stop Me Now | rock
    Queen | We Will Rock You | rock
    Queen | We Are the Champions | rock
    Ray Charles | Hit the Road Jack | soul
    Simon & Garfunkel | The Sound of Silence | country
    Simon & Garfunkel | Mrs. Robinson | country
    Steppenwolf | Born to Be Wild | rock
    Stevie Wonder | Superstition | soul
    The Beach Boys | Surfin' U.S.A. | rock
    The Beatles | Hey Jude | rock
    The Beatles | Here Comes the Sun | rock
    The Beatles | Let It Be | rock
    The Beatles | Yesterday | rock
    The Doors | Riders on the Storm | rock
    The Jackson 5 | I Want You Back | soul
    The Rolling Stones | Paint It, Black | rock
    The Rolling Stones | (I Can't Get No) Satisfaction | rock
    The Sugarhill Gang, Sugarhill Gang | Rapper's Delight | hiphop
    The Temptations | My Girl | soul
    Village People | Y.M.C.A. | soul`,
  "80s": `
    a-ha | Take On Me | pop
    AC/DC | Back in Black | rock
    AC/DC | You Shook Me All Night Long | rock
    Alphaville | Forever Young | pop
    Alphaville | Big in Japan | pop
    Beastie Boys | No Sleep Till Brooklyn | hiphop
    Billy Joel | Uptown Girl | rock
    Black Box | Ride on Time | dance
    Bobby Brown | My Prerogative | soul
    Bon Jovi | Livin' on a Prayer | rock
    Bon Jovi | You Give Love a Bad Name | rock
    Bonnie Tyler | Total Eclipse of the Heart | rock
    Bronski Beat | Smalltown Boy | dance
    Bruce Springsteen | Dancing in the Dark | rock
    Bryan Adams | Summer of '69 | rock
    Cyndi Lauper | Girls Just Want to Have Fun | pop
    Cyndi Lauper | Time After Time | pop
    De La Soul | Me Myself and I | hiphop
    Depeche Mode | Just Can't Get Enough | dance
    Diana Ross | Upside Down | soul
    Dire Straits | Money for Nothing | rock
    Dolly Parton | 9 to 5 | country
    Duran Duran | Hungry Like the Wolf | pop
    Europe | The Final Countdown | rock
    Eurythmics | Sweet Dreams (Are Made of This) | dance
    Foreigner | I Want to Know What Love Is | rock
    George Michael | Careless Whisper | pop
    Grandmaster Flash & The Furious Five, Grandmaster Flash | The Message | hiphop
    Guns N' Roses | Sweet Child O' Mine | rock
    Guns N' Roses | Paradise City | rock
    Inner City | Good Life | dance
    Irene Cara | Flashdance... What a Feeling | pop | What a Feeling, Flashdance
    Joan Jett & the Blackhearts, Joan Jett | I Love Rock 'n' Roll | rock
    Journey | Don't Stop Believin' | rock
    Kate Bush | Running Up That Hill (A Deal with God) | pop
    Kenny Loggins | Footloose | rock
    Kenny Loggins | Danger Zone | rock
    Kenny Rogers, Dolly Parton | Islands in the Stream | country
    Kool & The Gang | Celebration | soul
    Laura Branigan | Self Control | pop
    Lionel Richie | All Night Long (All Night) | soul
    LL Cool J | I Need Love | hiphop
    M/A/R/R/S | Pump Up the Volume | dance
    Madonna | Like a Prayer | pop
    Madonna | Material Girl | pop
    Marvin Gaye | Sexual Healing | soul
    Michael Jackson | Billie Jean | pop
    Michael Jackson | Beat It | pop
    Michael Jackson | Thriller | pop
    Michael Jackson | Smooth Criminal | pop
    Modern Talking | You're My Heart, You're My Soul | pop
    N.W.A. | Straight Outta Compton | hiphop
    New Order | Blue Monday | dance
    Pet Shop Boys | It's a Sin | dance
    Pet Shop Boys | West End Girls | dance
    Phil Collins | In the Air Tonight | rock
    Prince | Purple Rain | soul
    Prince | Kiss | soul
    Public Enemy | Fight the Power | hiphop
    Queen | I Want to Break Free | rock
    Ray Parker Jr. | Ghostbusters | pop
    Rick Astley | Never Gonna Give You Up | pop
    Rick James | Super Freak | soul
    Run-D.M.C. | It's Tricky | hiphop
    Run-D.M.C. | Walk This Way | hiphop
    Salt-N-Pepa | Push It | hiphop
    Simple Minds | Don't You (Forget About Me) | rock
    Slick Rick | Children's Story | hiphop
    Soft Cell | Tainted Love | dance
    Survivor | Eye of the Tiger | rock
    Suzanne Vega | Luka | country
    Talking Heads | Once in a Lifetime | rock
    Tears for Fears | Everybody Wants to Rule the World | pop
    Tears for Fears | Shout | pop
    Technotronic | Pump Up the Jam | dance
    The Bangles | Walk Like an Egyptian | pop
    The Police | Every Breath You Take | rock
    The Weather Girls | It's Raining Men | soul
    Tina Turner | What's Love Got to Do with It | soul
    Tone-Loc | Wild Thing | hiphop
    Toto | Africa | rock
    Tracy Chapman | Fast Car | country
    U2 | With or Without You | rock
    Van Halen | Jump | rock
    Wham! | Last Christmas | pop
    Wham! | Wake Me Up Before You Go-Go | pop
    Whitney Houston | I Wanna Dance with Somebody (Who Loves Me) | soul
    Willie Nelson | On the Road Again | country
    Yazoo | Don't Go | dance
    Young MC | Bust a Move | hiphop`,
  "90s": `
    2 Unlimited | No Limit | dance
    2Pac | California Love | hiphop
    2Pac | Changes | hiphop
    A Tribe Called Quest | Can I Kick It? | hiphop
    Ace of Base | All That She Wants | pop
    Ace of Base | The Sign | pop
    Alanis Morissette | Ironic | rock
    Aqua | Barbie Girl | pop
    ATB | 9 PM (Till I Come) | dance
    Backstreet Boys | I Want It That Way | pop
    Backstreet Boys | Everybody (Backstreet's Back) | pop
    Beastie Boys | Sabotage | hiphop
    Billy Ray Cyrus | Achy Breaky Heart | country
    Blackstreet | No Diggity | soul
    Boyz II Men | End of the Road | soul
    Britney Spears | ...Baby One More Time | pop
    Céline Dion | My Heart Will Go On | pop
    Cher | Believe | pop
    Coolio | Gangsta's Paradise | hiphop
    Corona | The Rhythm of the Night | dance
    Culture Beat | Mr. Vain | dance
    Cypress Hill | Insane in the Brain | hiphop
    Daft Punk | Around the World | dance
    Darude | Sandstorm | dance
    Des'ree | You Gotta Be | soul
    Destiny's Child | Say My Name | soul
    Dr. Alban | It's My Life | dance
    Dr. Dre | Still D.R.E. | hiphop
    Eiffel 65 | Blue (Da Ba Dee) | dance
    Eminem | My Name Is | hiphop
    En Vogue | Don't Let Go (Love) | soul
    Faithless | Insomnia | dance
    Fatboy Slim | Praise You | dance
    Foo Fighters | Everlong | rock
    Fool's Garden | Lemon Tree | pop
    Fugees | Killing Me Softly With His Song | hiphop | Killing Me Softly
    Fugees | Ready or Not | hiphop
    Gala | Freed from Desire | dance
    Goo Goo Dolls | Iris | rock
    Green Day | Basket Case | rock
    Haddaway | What Is Love | dance
    House of Pain | Jump Around | hiphop
    JAY-Z | Hard Knock Life (Ghetto Anthem) | hiphop
    La Bouche | Be My Lover | dance
    Lauryn Hill, Ms. Lauryn Hill | Doo Wop (That Thing) | hiphop
    LeAnn Rimes | How Do I Live | country
    Los del Río | Macarena | dance
    Lou Bega | Mambo No. 5 (A Little Bit of...) | pop
    Mariah Carey | All I Want for Christmas Is You | pop
    Mariah Carey | Fantasy | soul
    MC Hammer | U Can't Touch This | hiphop
    Metallica | Nothing Else Matters | rock
    Metallica | Enter Sandman | rock
    Montell Jordan | This Is How We Do It | soul
    Natalie Imbruglia | Torn | pop
    Naughty By Nature | Hip Hop Hooray | hiphop
    Nirvana | Smells Like Teen Spirit | rock
    Nirvana | Come as You Are | rock
    No Doubt | Don't Speak | rock
    Oasis | Wonderwall | rock
    Oasis | Don't Look Back in Anger | rock
    R.E.M. | Losing My Religion | rock
    Radiohead | Creep | rock
    Red Hot Chili Peppers | Under the Bridge | rock
    Rednex | Cotton Eye Joe | country
    Ricky Martin | Livin' la Vida Loca | pop
    Robbie Williams | Angels | pop
    Robert Miles | Children | dance
    Robin S | Show Me Love | dance
    Scatman John | Scatman (Ski-Ba-Bop-Ba-Dop-Bop) | dance
    Seal | Kiss from a Rose | soul
    Shania Twain | Man! I Feel Like a Woman! | country
    Shania Twain | That Don't Impress Me Much | country
    Shania Twain | You're Still the One | country
    Sinéad O'Connor | Nothing Compares 2 U | pop
    Sir Mix-A-Lot | Baby Got Back | hiphop
    SNAP! | Rhythm Is a Dancer | dance
    Snoop Dogg | Gin and Juice | hiphop
    Spice Girls | Wannabe | pop
    Stardust | Music Sounds Better with You | dance
    The Cranberries | Zombie | rock
    The Notorious B.I.G. | Big Poppa | hiphop
    The Notorious B.I.G. | Hypnotize | hiphop
    The Notorious B.I.G. | Juicy | hiphop
    The Offspring | Pretty Fly (For a White Guy) | rock
    The Prodigy | Breathe | dance
    The Prodigy | Firestarter | dance
    The Verve | Bitter Sweet Symphony | rock
    TLC | No Scrubs | soul
    TLC | Waterfalls | soul
    Toni Braxton | Un-Break My Heart | soul
    Vanilla Ice | Ice Ice Baby | hiphop
    Vengaboys | Boom, Boom, Boom, Boom!! | dance
    Vengaboys | We're Going to Ibiza | dance
    Warren G | Regulate | hiphop
    Will Smith | Gettin' Jiggy Wit It | hiphop
    Wu-Tang Clan | C.R.E.A.M. (Cash Rules Everything Around Me) | hiphop`,
  "2000s": `
    50 Cent | In Da Club | hiphop
    50 Cent | Candy Shop | hiphop
    Alicia Keys | If I Ain't Got You | soul
    Alicia Keys | Fallin' | soul
    Alicia Keys | No One | soul
    Amy Winehouse | Back to Black | soul
    Amy Winehouse | Rehab | soul
    Ashanti | Foolish | soul
    Avril Lavigne | Complicated | rock
    Avril Lavigne | Sk8er Boi | rock
    Basshunter | Now You're Gone | dance
    Benny Benassi | Satisfaction | dance
    Beyoncé | Crazy in Love | soul
    Beyoncé | Single Ladies (Put a Ring on It) | soul
    Beyoncé | Halo | soul
    Black Eyed Peas, The Black Eyed Peas | I Gotta Feeling | dance
    Black Eyed Peas, The Black Eyed Peas | Where Is the Love? | hiphop
    Bob Sinclar | Love Generation | dance
    Britney Spears | Toxic | pop
    Britney Spears | Oops!... I Did It Again | pop
    Carrie Underwood | Before He Cheats | country
    Cascada | Everytime We Touch | dance
    Chamillionaire | Ridin' | hiphop
    Christina Aguilera | Beautiful | pop
    Coldplay | Viva la Vida | rock
    Coldplay | Yellow | rock
    Coldplay | Clocks | rock
    Crazy Frog | Axel F | dance
    Crazy Town | Butterfly | rock
    Daft Punk | One More Time | dance
    Daft Punk | Harder, Better, Faster, Stronger | dance
    David Guetta | When Love Takes Over | dance
    Destiny's Child | Survivor | soul
    DMX | X Gon' Give It To Ya | hiphop
    Eminem | Lose Yourself | hiphop
    Eminem | The Real Slim Shady | hiphop
    Eminem | Without Me | hiphop
    Eminem | Stan | hiphop
    Eric Prydz | Call on Me | dance
    Evanescence | Bring Me to Life | rock
    Fall Out Boy | Sugar, We're Goin Down | rock
    Flo Rida | Low | hiphop
    Foo Fighters | The Pretender | rock
    Franz Ferdinand | Take Me Out | rock
    Gnarls Barkley | Crazy | soul
    Gorillaz | Feel Good Inc. | rock
    Gorillaz | Clint Eastwood | rock
    Green Day | Boulevard of Broken Dreams | rock
    Gwen Stefani | Hollaback Girl | pop
    Jack Johnson | Better Together | country
    James Blunt | You're Beautiful | pop
    Jason Mraz | I'm Yours | pop
    JAY-Z | 99 Problems | hiphop
    John Legend | Ordinary People | soul
    Johnny Cash | Hurt | country
    Justice | D.A.N.C.E. | dance
    Kanye West | Gold Digger | hiphop
    Kanye West | Stronger | hiphop
    Katy Perry | Hot n Cold | pop
    Katy Perry | I Kissed a Girl | pop
    Kelly Clarkson | Since U Been Gone | pop
    Kylie Minogue | Can't Get You Out of My Head | dance
    Lady A, Lady Antebellum | Need You Now | country
    Lady Gaga | Poker Face | pop
    Lady Gaga | Bad Romance | pop
    Lady Gaga | Just Dance | pop
    Lil Wayne | Lollipop | hiphop
    Linkin Park | In the End | rock
    Linkin Park | Numb | rock
    M.I.A. | Paper Planes | hiphop
    Mariah Carey | We Belong Together | soul
    Mary J. Blige | Family Affair | soul
    Miley Cyrus | Party in the U.S.A. | pop
    Missy Elliott | Get Ur Freak On | hiphop
    Missy Elliott | Work It | hiphop
    Modjo | Lady (Hear Me Tonight) | dance
    Muse | Supermassive Black Hole | rock
    My Chemical Romance | Welcome to the Black Parade | rock
    Ne-Yo | So Sick | soul
    Nelly | Hot in Herre | hiphop
    Nelly | Ride Wit Me | hiphop
    Nelly Furtado | Maneater | pop
    Nelly Furtado | I'm Like a Bird | pop
    Nickelback | How You Remind Me | rock
    O-Zone | Dragostea Din Tei | dance | Numa Numa
    OutKast | Hey Ya! | hiphop
    OutKast | Ms. Jackson | hiphop
    P!nk | So What | pop
    P!nk | Get the Party Started | pop
    Rascal Flatts | Life Is a Highway | country
    Rascal Flatts | What Hurts the Most | country
    Rihanna | Umbrella | pop
    Rihanna | Don't Stop the Music | dance
    Robbie Williams | Feel | pop
    Shakira | Hips Don't Lie | pop
    Shakira | Whenever, Wherever | pop
    Snoop Dogg | Drop It Like It's Hot | hiphop
    Spiller | Groovejet (If This Ain't Love) | dance
    System of a Down | Chop Suey! | rock
    System of a Down | Toxicity | rock
    t.A.T.u. | All the Things She Said | pop
    T.I. | Live Your Life | hiphop
    Taylor Swift | Love Story | country
    Taylor Swift | You Belong with Me | country
    The Killers | Mr. Brightside | rock
    The White Stripes | Seven Nation Army | rock
    Timbaland | Apologize | pop
    Usher | Yeah! | soul
    Vanessa Carlton | A Thousand Miles | pop
    Wheatus | Teenage Dirtbag | rock`,
  "2010s": `
    Adele | Rolling in the Deep | pop
    Adele | Someone Like You | pop
    Adele | Hello | pop
    Alan Walker | Faded | dance
    Aloe Blacc | I Need a Dollar | soul
    Arctic Monkeys | Do I Wanna Know? | rock
    Ariana Grande | thank u, next | pop
    Ariana Grande | 7 rings | pop
    Avicii | Wake Me Up | dance
    Avicii | Levels | dance
    Avicii | Hey Brother | dance
    Beyoncé | Love On Top | soul
    Billie Eilish | bad guy | pop
    Bruno Mars | Just the Way You Are | pop
    Bruno Mars | Locked Out of Heaven | pop
    Bruno Mars | Grenade | pop
    Calvin Harris | Summer | dance
    Camila Cabello | Havana | pop
    Cardi B | Bodak Yellow | hiphop
    Carly Rae Jepsen | Call Me Maybe | pop
    CeeLo Green | Forget You | soul
    Childish Gambino | Redbone | soul
    Chris Stapleton | Tennessee Whiskey | country
    Clean Bandit | Rather Be | dance
    Daft Punk, Pharrell Williams | Get Lucky | dance
    Dan + Shay | Tequila | country
    David Guetta, Sia | Titanium | dance
    DJ Snake | Turn Down for What | dance
    Drake | Hotline Bling | hiphop
    Drake | God's Plan | hiphop
    Drake | In My Feelings | hiphop
    Dua Lipa | New Rules | pop
    Ed Sheeran | Shape of You | pop
    Ed Sheeran | Perfect | pop
    Ed Sheeran | Thinking Out Loud | pop
    Ellie Goulding | Love Me Like You Do | pop
    Eminem | Love The Way You Lie | hiphop
    Eminem | Not Afraid | hiphop
    Fall Out Boy | Centuries | rock
    Fetty Wap | Trap Queen | hiphop
    Florida Georgia Line | Cruise | country
    Foster The People | Pumped Up Kicks | rock
    Frank Ocean | Thinkin Bout You | soul
    fun. | We Are Young | pop
    George Ezra | Budapest | country
    Gotye | Somebody That I Used to Know | pop
    Harry Styles | Watermelon Sugar | pop
    Hozier | Take Me to Church | rock
    Icona Pop | I Love It | dance
    Imagine Dragons | Radioactive | rock
    Imagine Dragons | Believer | rock
    Imagine Dragons | Demons | rock
    John Legend | All of Me | soul
    Juice WRLD | Lucid Dreams | hiphop
    Justin Bieber | Baby | pop
    Justin Bieber | Sorry | pop
    Justin Bieber | Love Yourself | pop
    Justin Timberlake | Can't Stop the Feeling! | pop
    Katy Perry | Firework | pop
    Katy Perry | Roar | pop
    Katy Perry | California Gurls | pop
    Kendrick Lamar | HUMBLE. | hiphop
    Kendrick Lamar | Swimming Pools (Drank) | hiphop
    Kesha, Ke$ha | TiK ToK | pop
    Khalid | Location | soul
    Khalid | Young Dumb & Broke | soul
    Kygo | Firestone | dance
    Lana Del Rey | Summertime Sadness | pop
    Lewis Capaldi | Someone You Loved | pop
    Lil Nas X | Old Town Road | hiphop
    LMFAO | Party Rock Anthem | dance
    Lorde | Royals | pop
    Luis Fonsi, Daddy Yankee | Despacito | pop
    Lukas Graham | 7 Years | pop
    Luke Combs | Beautiful Crazy | country
    Macklemore & Ryan Lewis, Macklemore, Ryan Lewis | Thrift Shop | hiphop
    Macklemore & Ryan Lewis, Macklemore, Ryan Lewis | Can't Hold Us | hiphop
    Major Lazer | Lean On | dance
    Mark Ronson, Bruno Mars | Uptown Funk | soul
    Maroon 5 | Moves Like Jagger | pop
    Maroon 5 | Sugar | pop
    Marshmello | Happier | dance
    Martin Garrix | Animals | dance
    Meghan Trainor | All About That Bass | pop
    Migos | Bad and Boujee | hiphop
    Miguel | Adorn | soul
    Miley Cyrus | Wrecking Ball | pop
    Mumford & Sons | I Will Wait | country
    Mumford & Sons | Little Lion Man | country
    Nicki Minaj | Super Bass | hiphop
    Of Monsters and Men | Little Talks | country
    One Direction | What Makes You Beautiful | pop
    OneRepublic | Counting Stars | pop
    Panic! At The Disco | High Hopes | rock
    Passenger | Let Her Go | country
    Pharrell Williams | Happy | pop
    Pitbull | Timber | hiphop
    Post Malone | rockstar | hiphop
    Post Malone, Swae Lee | Sunflower | hiphop
    PSY | Gangnam Style | pop
    Rae Sremmurd | Black Beatles | hiphop
    Rihanna | We Found Love | dance
    Rihanna | Diamonds | pop
    Robin Schulz | Sugar | dance
    Sam Smith | Stay with Me | pop
    Shawn Mendes | Stitches | pop
    Shawn Mendes, Camila Cabello | Señorita | pop
    Sia | Chandelier | pop
    Sia | Cheap Thrills | pop
    Swedish House Mafia | Don't You Worry Child | dance
    Taylor Swift | Shake It Off | pop
    Taylor Swift | Blank Space | pop
    The Black Keys | Lonely Boy | rock
    The Chainsmokers | Closer | dance
    The Lumineers | Ho Hey | country
    The Weeknd | Can't Feel My Face | soul
    The Weeknd | Starboy | soul
    Tones and I | Dance Monkey | pop
    Travis Scott | SICKO MODE | hiphop
    Twenty One Pilots | Stressed Out | rock
    Twenty One Pilots | Ride | rock
    Vance Joy | Riptide | country
    Walk the Moon | Shut Up and Dance | rock
    Wiz Khalifa, Charlie Puth | See You Again | hiphop
    Wiz Khalifa | Black and Yellow | hiphop
    Zedd | Clarity | dance`,
  "2020s": `
    24kGoldn | Mood | hiphop
    ACRAZE | Do It To It | dance
    Ariana Grande | positions | pop
    Artemas | i like the way you kiss me | pop
    Benson Boone | Beautiful Things | pop
    Beyoncé | TEXAS HOLD 'EM | country
    Beyoncé | CUFF IT | soul
    Billie Eilish | BIRDS OF A FEATHER | pop
    Billie Eilish | What Was I Made For? | pop
    Billie Eilish | Happier Than Ever | pop
    Bruno Mars, Silk Sonic | Leave The Door Open | soul
    BTS | Dynamite | pop
    BTS | Butter | pop
    Cardi B | WAP | hiphop
    cassö, RAYE | Prada | dance
    Central Cee, Dave | Sprinter | hiphop
    Chappell Roan | Good Luck, Babe! | pop
    Chappell Roan | Pink Pony Club | pop
    CKay | love nwantiti (ah ah ah) | soul
    Coi Leray | Players | hiphop
    DaBaby | ROCKSTAR | hiphop
    Dasha | Austin (Boots Stop Workin') | country
    David Guetta, Bebe Rexha | I'm Good (Blue) | dance
    Djo | End of Beginning | rock
    Doechii | DENIAL IS A RIVER | hiphop
    Doja Cat | Say So | pop
    Doja Cat | Paint The Town Red | hiphop
    Dua Lipa | Levitating | pop
    Dua Lipa | Don't Start Now | pop
    Dua Lipa | Houdini | pop
    Ed Sheeran | Bad Habits | pop
    Ed Sheeran | Shivers | pop
    Eliza Rose | B.O.T.A. (Baddest Of Them All) | dance
    Elton John, Dua Lipa | Cold Heart | dance
    Eminem | Houdini | hiphop
    FIFTY FIFTY | Cupid | pop
    Fontaines D.C. | Favourite | rock
    Foo Fighters | Rescued | rock
    Fred again.. | Marea (We've Lost Dancing) | dance
    Future | WAIT FOR U | hiphop
    Gayle | abcdefu | pop
    GIVĒON | Heartbreak Anniversary | soul
    Glass Animals | Heat Waves | rock
    Gracie Abrams | That's So True | pop
    Harry Styles | As It Was | pop
    Hozier | Too Sweet | rock
    Jack Harlow | First Class | hiphop
    Jelly Roll | Need A Favor | country
    Joel Corry, MNEK | Head & Heart | dance
    Kali Uchis | telepatía | soul
    Kendrick Lamar | Not Like Us | hiphop
    Kenya Grace | Strangers | dance
    Lady Gaga, Bruno Mars | Die With A Smile | pop
    Lil Nas X | MONTERO (Call Me By Your Name) | hiphop
    Lil Nas X | INDUSTRY BABY | hiphop
    Linkin Park | The Emptiness Machine | rock
    Lola Young | Messy | pop
    Luke Combs | Fast Car | country
    Machine Gun Kelly, mgk | my ex's best friend | rock
    Måneskin | Beggin' | rock
    Måneskin | I WANNA BE YOUR SLAVE | rock
    Masked Wolf | Astronaut In The Ocean | hiphop
    Master KG | Jerusalema | dance
    Megan Thee Stallion | Savage | hiphop
    Metro Boomin | Creepin' | hiphop
    Miley Cyrus | Flowers | pop
    Morgan Wallen | Last Night | country
    Muni Long | Made For Me | soul
    Noah Kahan | Stick Season | country
    Oliver Tree | Miss You | pop
    Olivia Rodrigo | drivers license | pop
    Olivia Rodrigo | good 4 u | pop
    Olivia Rodrigo | vampire | pop
    OneRepublic | I Ain't Worried | pop
    Peggy Gou | (It Goes Like) Nanana | dance
    Pop Smoke | What You Know Bout Love | hiphop
    Post Malone, Morgan Wallen | I Had Some Help | country
    RAYE | Escapism. | soul
    Rema | Calm Down | soul
    Riton, Nightcrawlers | Friday | dance
    Roddy Ricch | The Box | hiphop
    ROSÉ, Bruno Mars | APT. | pop
    Sabrina Carpenter | Espresso | pop
    Sabrina Carpenter | Please Please Please | pop
    Sam Fender | Seventeen Going Under | rock
    Sam Smith, Kim Petras | Unholy | pop
    Shaboozey | A Bar Song (Tipsy) | country
    Steve Lacy | Bad Habit | soul
    SZA | Kill Bill | soul
    SZA | Snooze | soul
    Tate McRae | greedy | pop
    Taylor Swift | Anti-Hero | pop
    Taylor Swift | cardigan | pop
    Taylor Swift | Fortnight | pop
    Teddy Swims | Lose Control | soul
    The Kid LAROI, Justin Bieber | STAY | pop
    The Rolling Stones | Angry | rock
    The Weeknd | Blinding Lights | soul
    The Weeknd | Save Your Tears | soul
    Tiësto | The Business | dance
    Tom Odell | Black Friday | pop
    Travis Scott | FE!N | hiphop
    Tyla | Water | soul
    Victoria Monét | On My Mama | soul
    Wet Leg | Chaise Longue | rock
    Zach Bryan, Kacey Musgraves | I Remember Everything | country
    Zach Bryan | Something in the Orange | country`,
  german: `
    Andreas Bourani | Auf uns | pop
    AnnenMayKantereit | Pocahontas | rock
    AnnenMayKantereit | Oft gefragt | rock
    Apache 207 | Roller | hiphop
    Apache 207, Udo Lindenberg | Komet | hiphop
    Ayliva, Apache 207 | Wunder | pop
    Beginner, Absolute Beginner | Liebeslied | hiphop
    Böhse Onkelz | Auf gute Freunde | rock
    Bushido | Für immer jung | hiphop
    Capital Bra | Cherry Lady | hiphop
    CRO | Easy | hiphop
    CRO | Traum | hiphop
    Culcha Candela | Hamma! | hiphop
    Deichkind | Remmidemmi (Yippie Yippie Yeah) | dance
    Deichkind | Leider geil | hiphop
    Die Ärzte | Schrei nach Liebe | rock
    Die Ärzte | Junge | rock
    Die Ärzte | Zu spät | rock
    Die Fantastischen Vier, Fanta 4 | Die da!?! | hiphop
    Die Fantastischen Vier, Fanta 4 | Zusammen | hiphop
    Die Toten Hosen | Tage wie diese | rock
    Die Toten Hosen | Hier kommt Alex | rock
    DJ Robin, Schürze | Layla | pop
    Falco | Rock Me Amadeus | pop
    Falco | Der Kommissar | pop
    Fettes Brot | Jein | hiphop
    Fettes Brot | Nordisch by Nature | hiphop
    Freundeskreis | A-N-N-A | hiphop
    Geier Sturzflug | Bruttosozialprodukt | pop
    Helene Fischer | Atemlos durch die Nacht | pop | Atemlos
    Herbert Grönemeyer | Männer | rock
    Herbert Grönemeyer | Bochum | rock
    Herbert Grönemeyer | Mensch | rock
    Hubert Kah | Sternenhimmel | pop
    Joris | Herz über Kopf | pop
    Juli | Perfekte Welle | rock
    Jürgen Drews | Ein Bett im Kornfeld | pop
    Kraftklub | Songs für Liam | rock
    Kraftwerk | Das Model | dance
    LEA | Leiser | pop
    Marius Müller-Westernhagen, Westernhagen | Freiheit | rock
    Mark Forster | Chöre | pop
    Marteria | Lila Wolken | hiphop
    Marteria | Kids (2 Finger an den Kopf) | hiphop
    Matthias Reim | Verdammt, ich lieb' Dich | pop
    Max Giesinger | 80 Millionen | pop
    Mickie Krause | Schatzi schenk mir ein Foto | pop
    Nena | 99 Luftballons | pop
    Nena | Irgendwie, irgendwo, irgendwann | pop
    Nina Chuba | Wildberry Lillet | hiphop
    Paul Kalkbrenner | Sky and Sand | dance
    Peter Fox | Haus am See | hiphop
    Peter Fox | Schwarz zu blau | hiphop
    Peter Fox, Inéz | Zukunft Pink | hiphop
    Peter Schilling | Major Tom (Völlig losgelöst) | pop
    Philipp Poisel | Eiserner Steg | country
    Rammstein | Du hast | rock
    Rammstein | Sonne | rock
    Rammstein | Engel | rock
    Reinhard Mey | Über den Wolken | country
    Sarah Connor | Wie schön Du bist | pop
    Scooter | How Much Is the Fish? | dance
    Scooter | Hyper Hyper | dance
    Seeed | Ding | soul
    Seeed | Augenbling | soul
    Shirin David | Bauch Beine Po | hiphop
    Sido | Bilder im Kopf | hiphop
    Sido, Mark Forster | Au Revoir | hiphop
    Sido | Mein Block | hiphop
    Silbermond | Symphonie | rock
    Söhne Mannheims | Und wenn ein Lied | soul
    Spider Murphy Gang | Skandal im Sperrbezirk | rock
    Sportfreunde Stiller | Ein Kompliment | rock
    Sportfreunde Stiller | Applaus, Applaus | rock
    Tim Bendzko | Nur noch kurz die Welt retten | pop
    Trio | Da Da Da | pop
    Truck Stop | Der wilde wilde Westen | country
    Udo Jürgens | Griechischer Wein | pop
    Udo Jürgens | Ich war noch niemals in New York | pop
    Udo Lindenberg | Sonderzug nach Pankow | rock
    Wir sind Helden | Denkmal | rock
    Wir sind Helden | Nur ein Wort | rock
    Wolfgang Petry | Wahnsinn | pop
    Xavier Naidoo | Dieser Weg | soul`,
} as const;

export type Pack = keyof typeof LISTS;
export const PACKS = Object.keys(LISTS) as Pack[];
export const GENRES = ["pop", "rock", "hiphop", "dance", "soul", "country"] as const;
export type Genre = (typeof GENRES)[number];
export type Song = { title: string; artists: string[]; genre: Genre; aliases: string[] };

// "Earth, Wind & Fire" is one artist, so its comma does not separate two.
const ONE_NAME = /Earth, Wind & Fire/;
const names = (text = "") => (ONE_NAME.test(text) ? [text] : text.split(", ").filter(Boolean));

export const SONGS: Record<Pack, Song[]> = Object.fromEntries(
  Object.entries(LISTS).map(([pack, list]) => [pack, list.trim().split("\n").map((line) => {
    const [artists, title, genre, aliases] = line.trim().split(" | ");
    return { title: title!, artists: names(artists), genre: genre as Genre, aliases: names(aliases) };
  })]),
) as Record<Pack, Song[]>;

/** The songs that fit both choices, one list for each pack. */
export const songsFor = (packs: Pack[], genres: Genre[]): Song[][] =>
  packs.map((pack) => SONGS[pack].filter((song) => genres.includes(song.genre)));
