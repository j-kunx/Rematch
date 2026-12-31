/** The songs, one per line: "Artist | Title | genre | other names that count as well". Several artists are separated by commas. */
const LISTS = {
  older: `
    ABBA | Dancing Queen | pop
    ABBA | Mamma Mia | pop
    ABBA | Waterloo | pop
    ABBA | Gimme! Gimme! Gimme! (A Man After Midnight) | pop
    ABBA | Take a Chance on Me | pop
    ABBA | Money, Money, Money | pop
    ABBA | Fernando | pop
    ABBA | Knowing Me, Knowing You | pop
    ABBA | Voulez-Vous | pop
    AC/DC | Highway to Hell | rock
    Aerosmith | Dream On | rock
    Al Green | Let's Stay Together | soul
    Aretha Franklin | Respect | soul
    Barry Manilow | Copacabana (At the Copa) | pop
    Bee Gees | Stayin' Alive | soul
    Bee Gees | How Deep Is Your Love | soul
    Bee Gees | Night Fever | soul
    Ben E. King | Stand by Me | soul
    Bill Withers | Ain't No Sunshine | soul
    Bill Withers | Lovely Day | soul
    Billy Joel | Piano Man | rock
    Black Sabbath | Paranoid | rock
    Blondie | Heart of Glass | rock
    Blondie | One Way or Another | rock
    Blue Öyster Cult | (Don't Fear) The Reaper | rock
    Bob Dylan | Blowin' in the Wind | country
    Bob Dylan | Like a Rolling Stone | country
    Bob Dylan | Knockin' on Heaven's Door | country
    Bob Marley & The Wailers, Bob Marley | Could You Be Loved | soul
    Bob Marley & The Wailers, Bob Marley | Is This Love | soul
    Bob Marley & The Wailers, Bob Marley | Three Little Birds | soul
    Bob Marley & The Wailers, Bob Marley | No Woman, No Cry | soul
    Bob Marley & The Wailers, Bob Marley | Jamming | soul
    Boney M. | Rasputin | soul
    Boney M. | Daddy Cool | soul
    Boney M. | Ma Baker | soul
    Boney M. | Rivers of Babylon | soul
    Boston | More Than a Feeling | rock
    Carl Douglas | Kung Fu Fighting | soul
    Carly Simon | You're So Vain | pop
    Cat Stevens | Father and Son | country
    CHIC | Le Freak | soul
    Chuck Berry | Johnny B. Goode | rock
    Creedence Clearwater Revival, CCR | Fortunate Son | rock
    Creedence Clearwater Revival, CCR | Have You Ever Seen the Rain | rock
    Creedence Clearwater Revival, CCR | Bad Moon Rising | rock
    David Bowie | Heroes | rock
    David Bowie | Space Oddity | rock
    David Bowie | Starman | rock
    Dean Martin | That's Amore | pop
    Deep Purple | Smoke on the Water | rock
    Dire Straits | Sultans of Swing | rock
    Dolly Parton | Jolene | country
    Don McLean | American Pie | country
    Donna Summer | Hot Stuff | soul
    Donna Summer | I Feel Love | dance
    Eagles | Hotel California | rock
    Earth, Wind & Fire | September | soul
    Earth, Wind & Fire | Boogie Wonderland | soul
    Electric Light Orchestra, ELO | Mr. Blue Sky | rock
    Elton John | Tiny Dancer | rock
    Elton John | Rocket Man | rock
    Elton John | Your Song | rock
    Elton John | Crocodile Rock | rock
    Elvis Presley | Jailhouse Rock | rock
    Elvis Presley | Can't Help Falling in Love | rock
    Elvis Presley | Hound Dog | rock
    Elvis Presley | Suspicious Minds | rock
    Etta James | At Last | soul
    Fleetwood Mac | Dreams | rock
    Fleetwood Mac | Go Your Own Way | rock
    Fleetwood Mac | The Chain | rock
    Frank Sinatra | My Way | pop
    Frank Sinatra | Fly Me to the Moon | pop
    Gerry Rafferty | Baker Street | rock
    Glen Campbell | Rhinestone Cowboy | country
    Gloria Gaynor | I Will Survive | soul
    James Brown | I Got You (I Feel Good) | soul | I Feel Good
    Jimi Hendrix | All Along the Watchtower | rock
    John Denver | Take Me Home, Country Roads | country | Country Roads
    John Lennon | Imagine | rock
    Johnny Cash | Ring of Fire | country
    Kansas | Carry on Wayward Son | rock
    Kenny Rogers | The Gambler | country
    KISS | I Was Made for Lovin' You | rock
    Led Zeppelin | Stairway to Heaven | rock
    Led Zeppelin | Whole Lotta Love | rock
    Led Zeppelin | Immigrant Song | rock
    Louis Armstrong | What a Wonderful World | soul
    Lynyrd Skynyrd | Sweet Home Alabama | rock
    Marvin Gaye | Ain't No Mountain High Enough | soul
    Marvin Gaye | I Heard It Through the Grapevine | soul
    Michael Jackson | Don't Stop 'Til You Get Enough | soul
    Nancy Sinatra | These Boots Are Made for Walkin' | pop
    Neil Diamond | Sweet Caroline | pop
    Nina Simone | Feeling Good | soul
    Otis Redding | (Sittin' On) The Dock of the Bay | soul
    Percy Sledge | When a Man Loves a Woman | soul
    Pink Floyd | Another Brick in the Wall | rock | Another Brick in the Wall Part 2
    Pink Floyd | Wish You Were Here | rock
    Pink Floyd | Money | rock
    Queen | Bohemian Rhapsody | rock
    Queen | Don't Stop Me Now | rock
    Queen | We Will Rock You | rock
    Queen | We Are the Champions | rock
    Queen | Somebody to Love | rock
    Queen | Killer Queen | rock
    Queen | Crazy Little Thing Called Love | rock
    Queen | Bicycle Race | rock
    Ramones | Blitzkrieg Bop | rock
    Ray Charles | Hit the Road Jack | soul
    Ritchie Valens | La Bamba | pop
    Roy Orbison | Oh, Pretty Woman | pop
    Simon & Garfunkel | The Sound of Silence | country
    Simon & Garfunkel | Mrs. Robinson | country
    Sister Sledge | We Are Family | soul
    Steppenwolf | Born to Be Wild | rock
    Stevie Wonder | Superstition | soul
    Stevie Wonder | Isn't She Lovely | soul
    Supertramp | The Logical Song | rock
    Supertramp | Breakfast in America | rock
    The Animals | The House of the Rising Sun | rock
    The Beach Boys | Surfin' U.S.A. | rock
    The Beatles | Hey Jude | rock
    The Beatles | Here Comes the Sun | rock
    The Beatles | Let It Be | rock
    The Beatles | Yesterday | rock
    The Beatles | Twist and Shout | rock
    The Beatles | Come Together | rock
    The Beatles | Yellow Submarine | rock
    The Beatles | Help! | rock
    The Beatles | All You Need Is Love | rock
    The Beatles | Eleanor Rigby | rock
    The Beatles | I Want to Hold Your Hand | rock
    The Buggles | Video Killed the Radio Star | pop
    The Clash | London Calling | rock
    The Doors | Riders on the Storm | rock
    The Jackson 5 | I Want You Back | soul
    The Jackson 5 | ABC | soul
    The Kinks | You Really Got Me | rock
    The Knack | My Sharona | rock
    The Mamas & The Papas | California Dreamin' | pop
    The Monkees | I'm a Believer | pop
    The Police | Roxanne | rock
    The Rolling Stones | Paint It, Black | rock
    The Rolling Stones | (I Can't Get No) Satisfaction | rock
    The Rolling Stones | Sympathy for the Devil | rock
    The Rolling Stones | Angie | rock
    The Rolling Stones | Gimme Shelter | rock
    The Sugarhill Gang, Sugarhill Gang | Rapper's Delight | hiphop
    The Temptations | My Girl | soul
    The Trammps | Disco Inferno | soul
    Toto | Hold the Line | rock
    Van Morrison | Brown Eyed Girl | country
    Village People | Y.M.C.A. | soul
    Wild Cherry | Play That Funky Music | soul`,
  "80s": `
    a-ha | Take On Me | pop
    AC/DC | Back in Black | rock
    AC/DC | You Shook Me All Night Long | rock
    AC/DC | Thunderstruck | rock
    AC/DC | Hells Bells | rock
    Alphaville | Forever Young | pop
    Alphaville | Big in Japan | pop
    Baltimora | Tarzan Boy | pop
    Bananarama | Venus | pop
    Beastie Boys | No Sleep Till Brooklyn | hiphop
    Belinda Carlisle | Heaven Is a Place on Earth | pop
    Berlin | Take My Breath Away | pop
    Bill Medley, Jennifer Warnes | (I've Had) The Time of My Life | pop
    Billy Idol | Rebel Yell | rock
    Billy Joel | Uptown Girl | rock
    Billy Joel | We Didn't Start the Fire | rock
    Black Box | Ride on Time | dance
    Bobby Brown | My Prerogative | soul
    Bobby McFerrin | Don't Worry Be Happy | pop
    Bon Jovi | Livin' on a Prayer | rock
    Bon Jovi | You Give Love a Bad Name | rock
    Bon Jovi | Wanted Dead or Alive | rock
    Bonnie Tyler | Total Eclipse of the Heart | rock
    Bonnie Tyler | Holding Out for a Hero | rock
    Bronski Beat | Smalltown Boy | dance
    Bruce Springsteen | Dancing in the Dark | rock
    Bruce Springsteen | Born in the U.S.A. | rock
    Bryan Adams | Summer of '69 | rock
    Bryan Adams | Heaven | rock
    Culture Club | Karma Chameleon | pop
    Cyndi Lauper | Girls Just Want to Have Fun | pop
    Cyndi Lauper | Time After Time | pop
    Cyndi Lauper | True Colors | pop
    Daryl Hall & John Oates, Hall & Oates | Maneater | soul
    Daryl Hall & John Oates, Hall & Oates | You Make My Dreams (Come True) | soul
    David Bowie | Let's Dance | rock
    De La Soul | Me Myself and I | hiphop
    Dead Or Alive | You Spin Me Round (Like a Record) | dance
    Def Leppard | Pour Some Sugar on Me | rock
    Depeche Mode | Just Can't Get Enough | dance
    Depeche Mode | Personal Jesus | dance
    Depeche Mode | Enjoy the Silence | dance
    Dexys Midnight Runners | Come On Eileen | pop
    Diana Ross | Upside Down | soul
    Dire Straits | Money for Nothing | rock
    Dire Straits | Walk of Life | rock
    Dolly Parton | 9 to 5 | country
    Duran Duran | Hungry Like the Wolf | pop
    Duran Duran | Rio | pop
    Eddy Grant | Electric Avenue | pop
    Erasure | A Little Respect | dance
    Europe | The Final Countdown | rock
    Eurythmics | Sweet Dreams (Are Made of This) | dance
    Eurythmics | There Must Be an Angel (Playing with My Heart) | dance
    Foreigner | I Want to Know What Love Is | rock
    Frankie Goes To Hollywood | Relax | dance
    George Michael | Careless Whisper | pop
    George Michael | Faith | pop
    Grandmaster Flash & The Furious Five, Grandmaster Flash | The Message | hiphop
    Guns N' Roses | Sweet Child O' Mine | rock
    Guns N' Roses | Paradise City | rock
    Guns N' Roses | Welcome to the Jungle | rock
    Huey Lewis & The News | The Power of Love | rock
    Inner City | Good Life | dance
    Irene Cara | Flashdance... What a Feeling | pop | What a Feeling, Flashdance
    Iron Maiden | The Trooper | rock
    Iron Maiden | Run to the Hills | rock
    Joan Jett & the Blackhearts, Joan Jett | I Love Rock 'n' Roll | rock
    Journey | Don't Stop Believin' | rock
    Joy Division | Love Will Tear Us Apart | rock
    Kaoma | Lambada | pop
    Kate Bush | Running Up That Hill (A Deal with God) | pop
    Katrina & The Waves | Walking on Sunshine | pop
    Kenny Loggins | Footloose | rock
    Kenny Loggins | Danger Zone | rock
    Kenny Rogers, Dolly Parton | Islands in the Stream | country
    Kim Wilde | Kids in America | pop
    Kool & The Gang | Celebration | soul
    Kool & The Gang | Ladies' Night | soul
    Kool & The Gang | Get Down On It | soul
    Kylie Minogue | The Loco-Motion | pop
    Laura Branigan | Self Control | pop
    Lionel Richie | All Night Long (All Night) | soul
    Lionel Richie | Hello | soul
    LL Cool J | I Need Love | hiphop
    M/A/R/R/S | Pump Up the Volume | dance
    Madonna | Like a Prayer | pop
    Madonna | Material Girl | pop
    Madonna | Like a Virgin | pop
    Madonna | La Isla Bonita | pop
    Madonna | Papa Don't Preach | pop
    Madonna | Into the Groove | pop
    Marvin Gaye | Sexual Healing | soul
    Men At Work | Down Under | pop
    Metallica | Master of Puppets | rock
    Metallica | One | rock
    Michael Jackson | Billie Jean | pop
    Michael Jackson | Beat It | pop
    Michael Jackson | Thriller | pop
    Michael Jackson | Smooth Criminal | pop
    Michael Jackson | Bad | pop
    Michael Jackson | Man in the Mirror | pop
    Michael Jackson | The Way You Make Me Feel | pop
    Midnight Oil | Beds Are Burning | rock
    Modern Talking | You're My Heart, You're My Soul | pop
    Modern Talking | Cheri, Cheri Lady | pop
    Modern Talking | Brother Louie | pop
    Motörhead | Ace of Spades | rock
    N.W.A. | Straight Outta Compton | hiphop
    New Order | Blue Monday | dance
    Opus | Live Is Life | pop
    Orchestral Manoeuvres In The Dark, OMD | Enola Gay | dance
    Ozzy Osbourne | Crazy Train | rock
    Paul Simon | You Can Call Me Al | pop
    Pet Shop Boys | It's a Sin | dance
    Pet Shop Boys | West End Girls | dance
    Phil Collins | In the Air Tonight | rock
    Phil Collins | Another Day in Paradise | rock
    Prince | Purple Rain | soul
    Prince | Kiss | soul
    Prince | When Doves Cry | soul
    Prince | 1999 | soul
    Prince | Raspberry Beret | soul
    Public Enemy | Fight the Power | hiphop
    Queen | I Want to Break Free | rock
    Queen | Radio Ga Ga | rock
    Queen | Another One Bites the Dust | rock
    Queen | Under Pressure | rock
    Queen | I Want It All | rock
    Queen | A Kind of Magic | rock
    Queen | Who Wants to Live Forever | rock
    Ray Parker Jr. | Ghostbusters | pop
    Rick Astley | Never Gonna Give You Up | pop
    Rick James | Super Freak | soul
    Rick Springfield | Jessie's Girl | rock
    Rob Base & DJ EZ Rock, Rob Base | It Takes Two | hiphop
    Roxette | The Look | rock
    Roxette | Listen to Your Heart | rock
    Run-D.M.C. | It's Tricky | hiphop
    Run-D.M.C. | Walk This Way | hiphop
    Sade | Smooth Operator | soul
    Salt-N-Pepa | Push It | hiphop
    Sandra | (I'll Never Be) Maria Magdalena | pop
    Scorpions | Rock You Like a Hurricane | rock
    Simple Minds | Don't You (Forget About Me) | rock
    Slick Rick | Children's Story | hiphop
    Soft Cell | Tainted Love | dance
    Spandau Ballet | Gold | pop
    Starship | We Built This City | rock
    Stevie Wonder | I Just Called to Say I Love You | soul
    Survivor | Eye of the Tiger | rock
    Suzanne Vega | Luka | country
    Suzanne Vega | Tom's Diner | country
    Talking Heads | Once in a Lifetime | rock
    Tears for Fears | Everybody Wants to Rule the World | pop
    Tears for Fears | Shout | pop
    Technotronic | Pump Up the Jam | dance
    The Bangles | Walk Like an Egyptian | pop
    The Clash | Should I Stay or Should I Go | rock
    The Cure | Boys Don't Cry | rock
    The Cure | Friday I'm in Love | rock
    The Human League | Don't You Want Me | dance
    The Pogues | Fairytale of New York | country
    The Pointer Sisters | I'm So Excited | soul
    The Police | Every Breath You Take | rock
    The Proclaimers | I'm Gonna Be (500 Miles) | country
    The Weather Girls | It's Raining Men | soul
    Tina Turner | What's Love Got to Do with It | soul
    Tina Turner | The Best | soul
    Tom Petty | Free Fallin' | rock
    Tone-Loc | Wild Thing | hiphop
    Toni Basil | Mickey | pop
    Toto | Africa | rock
    Tracy Chapman | Fast Car | country
    Twisted Sister | We're Not Gonna Take It | rock
    U2 | With or Without You | rock
    U2 | I Still Haven't Found What I'm Looking For | rock
    U2 | Sunday Bloody Sunday | rock
    UB40 | Red Red Wine | soul
    Van Halen | Jump | rock
    Visage | Fade to Grey | dance
    Wham! | Last Christmas | pop
    Wham! | Wake Me Up Before You Go-Go | pop
    Wham! | Club Tropicana | pop
    Whitesnake | Here I Go Again | rock
    Whitney Houston | I Wanna Dance with Somebody (Who Loves Me) | soul
    Whitney Houston | How Will I Know | soul
    Willie Nelson | On the Road Again | country
    Yazoo | Don't Go | dance
    Young MC | Bust a Move | hiphop
    ZZ Top | Sharp Dressed Man | rock`,
  "90s": `
    2 Unlimited | No Limit | dance
    2Pac | California Love | hiphop
    2Pac | Changes | hiphop
    2Pac | Hit 'Em Up | hiphop
    2Pac | Ambitionz Az A Ridah | hiphop
    4 Non Blondes | What's Up? | rock
    A Tribe Called Quest | Can I Kick It? | hiphop
    Ace of Base | All That She Wants | pop
    Ace of Base | The Sign | pop
    Ace of Base | Happy Nation | pop
    Ace of Base | Beautiful Life | pop
    Aerosmith | I Don't Want to Miss a Thing | rock
    Alanis Morissette | Ironic | rock
    Alanis Morissette | You Oughta Know | rock
    Aqua | Barbie Girl | pop
    Aqua | Doctor Jones | pop
    ATB | 9 PM (Till I Come) | dance
    Backstreet Boys | I Want It That Way | pop
    Backstreet Boys | Everybody (Backstreet's Back) | pop
    Backstreet Boys | As Long as You Love Me | pop
    Beastie Boys | Sabotage | hiphop
    Beastie Boys | Intergalactic | hiphop
    Billy Ray Cyrus | Achy Breaky Heart | country
    Blackstreet | No Diggity | soul
    blink-182 | All the Small Things | rock
    blink-182 | What's My Age Again? | rock
    Blur | Song 2 | rock
    Bomfunk MC's | Freestyler | dance
    Bon Jovi | Always | rock
    Boyz II Men | End of the Road | soul
    Britney Spears | ...Baby One More Time | pop
    Britney Spears | (You Drive Me) Crazy | pop
    Britney Spears | Sometimes | pop
    Bryan Adams | (Everything I Do) I Do It for You | pop
    Céline Dion | My Heart Will Go On | pop
    Cher | Believe | pop
    Cher | Strong Enough | dance
    Christina Aguilera | Genie in a Bottle | pop
    Chumbawamba | Tubthumping | pop
    Coolio | Gangsta's Paradise | hiphop
    Corona | The Rhythm of the Night | dance
    Crystal Waters | Gypsy Woman (She's Homeless) | dance
    Culture Beat | Mr. Vain | dance
    Cypress Hill | Insane in the Brain | hiphop
    Daft Punk | Around the World | dance
    Darude | Sandstorm | dance
    Des'ree | You Gotta Be | soul
    Destiny's Child | Say My Name | soul
    Dido | Thank You | pop
    DJ BoBo | Everybody | dance
    Dr. Alban | It's My Life | dance
    Dr. Dre | Still D.R.E. | hiphop
    Dr. Dre | The Next Episode | hiphop
    Dr. Dre | Forgot About Dre | hiphop
    Dr. Dre | Nuthin' But A "G" Thang | hiphop
    Eagle-Eye Cherry | Save Tonight | rock
    Eiffel 65 | Blue (Da Ba Dee) | dance
    Eiffel 65 | Move Your Body | dance
    Elton John | Can You Feel the Love Tonight | pop
    Eminem | My Name Is | hiphop
    En Vogue | Don't Let Go (Love) | soul
    Everything But The Girl | Missing | dance
    Extreme | More Than Words | rock
    Faithless | Insomnia | dance
    Fatboy Slim | Praise You | dance
    Fatboy Slim | The Rockafeller Skank | dance
    Foo Fighters | Everlong | rock
    Foo Fighters | Learn to Fly | rock
    Fool's Garden | Lemon Tree | pop
    Fugees | Killing Me Softly With His Song | hiphop | Killing Me Softly
    Fugees | Ready or Not | hiphop
    Gala | Freed from Desire | dance
    Gigi D'Agostino | Bla Bla Bla | dance
    Ginuwine | Pony | soul
    Goo Goo Dolls | Iris | rock
    Green Day | Basket Case | rock
    Green Day | Good Riddance (Time of Your Life) | rock
    Green Day | When I Come Around | rock
    Guns N' Roses | November Rain | rock
    Haddaway | What Is Love | dance
    Hanson | MMMBop | pop
    House of Pain | Jump Around | hiphop
    Ice Cube | It Was a Good Day | hiphop
    Inner Circle | Sweat (A La La La La Long) | dance
    Jamiroquai | Virtual Insanity | pop
    JAY-Z | Hard Knock Life (Ghetto Anthem) | hiphop
    Jennifer Lopez | If You Had My Love | pop
    Kris Kross | Jump | hiphop
    La Bouche | Be My Lover | dance
    Lauryn Hill, Ms. Lauryn Hill | Doo Wop (That Thing) | hiphop
    LeAnn Rimes | How Do I Live | country
    Lenny Kravitz | Are You Gonna Go My Way | rock
    Lenny Kravitz | Fly Away | rock
    Limp Bizkit | Break Stuff | rock
    Los del Río | Macarena | dance
    Lou Bega | Mambo No. 5 (A Little Bit of...) | pop
    Madonna | Vogue | pop
    Madonna | Frozen | pop
    Mariah Carey | All I Want for Christmas Is You | pop
    Mariah Carey | Fantasy | soul
    Mariah Carey | Without You | soul
    Mariah Carey | Always Be My Baby | soul
    Massive Attack | Teardrop | dance
    MC Hammer | U Can't Touch This | hiphop
    Meat Loaf | I'd Do Anything for Love (But I Won't Do That) | rock
    Metallica | Nothing Else Matters | rock
    Metallica | Enter Sandman | rock
    Metallica | The Unforgiven | rock
    Michael Jackson | Black or White | pop
    Michael Jackson | They Don't Care About Us | pop
    Michael Jackson | Earth Song | pop
    Michael Jackson | You Are Not Alone | pop
    Michael Jackson | Remember the Time | pop
    Mobb Deep | Shook Ones, Pt. II | hiphop
    Moby | Porcelain | dance
    Montell Jordan | This Is How We Do It | soul
    Mr. President | Coco Jamboo | pop
    Natalie Imbruglia | Torn | pop
    Naughty By Nature | Hip Hop Hooray | hiphop
    Nirvana | Smells Like Teen Spirit | rock
    Nirvana | Come as You Are | rock
    Nirvana | Heart-Shaped Box | rock
    Nirvana | Lithium | rock
    No Doubt | Don't Speak | rock
    *NSYNC | Bye Bye Bye | pop
    Oasis | Wonderwall | rock
    Oasis | Don't Look Back in Anger | rock
    Pearl Jam | Alive | rock
    Puff Daddy, Diddy | I'll Be Missing You | hiphop
    Queen | The Show Must Go On | rock
    R.E.M. | Losing My Religion | rock
    R.E.M. | Everybody Hurts | rock
    Radiohead | Creep | rock
    Radiohead | Karma Police | rock
    Radiohead | No Surprises | rock
    Rage Against The Machine | Killing in the Name | rock
    Red Hot Chili Peppers | Under the Bridge | rock
    Red Hot Chili Peppers | Californication | rock
    Red Hot Chili Peppers | Otherside | rock
    Red Hot Chili Peppers | Scar Tissue | rock
    Rednex | Cotton Eye Joe | country
    Ricky Martin | Livin' la Vida Loca | pop
    Right Said Fred | I'm Too Sexy | pop
    Robbie Williams | Angels | pop
    Robbie Williams | Let Me Entertain You | pop
    Robert Miles | Children | dance
    Robin S | Show Me Love | dance
    Roxette | It Must Have Been Love | pop
    Roxette | Joyride | pop
    Run-D.M.C. | It's Like That | hiphop
    Salt-N-Pepa | Let's Talk About Sex | hiphop
    Salt-N-Pepa | Shoop | hiphop
    Santana | Smooth | rock
    Savage Garden | Truly Madly Deeply | pop
    Scatman John | Scatman (Ski-Ba-Bop-Ba-Dop-Bop) | dance
    Scorpions | Wind of Change | rock
    Seal | Kiss from a Rose | soul
    Shaggy | Boombastic | soul
    Shania Twain | Man! I Feel Like a Woman! | country
    Shania Twain | That Don't Impress Me Much | country
    Shania Twain | You're Still the One | country
    Shanice | I Love Your Smile | soul
    Sinéad O'Connor | Nothing Compares 2 U | pop
    Sir Mix-A-Lot | Baby Got Back | hiphop
    Sixpence None The Richer | Kiss Me | pop
    Skee-Lo | I Wish | hiphop
    Smash Mouth | All Star | rock
    SNAP! | Rhythm Is a Dancer | dance
    Snap! | The Power | dance
    Snoop Dogg | Gin and Juice | hiphop
    Soundgarden | Black Hole Sun | rock
    Spice Girls | Wannabe | pop
    Spice Girls | Stop | pop
    Spice Girls | Spice Up Your Life | pop
    Spice Girls | Say You'll Be There | pop
    Spice Girls | 2 Become 1 | pop
    Stardust | Music Sounds Better with You | dance
    Take That | Back for Good | pop
    The Cardigans | Lovefool | pop
    The Chemical Brothers | Hey Boy Hey Girl | dance
    The Cranberries | Zombie | rock
    The Cranberries | Linger | rock
    The Cranberries | Dreams | rock
    The Notorious B.I.G. | Big Poppa | hiphop
    The Notorious B.I.G. | Hypnotize | hiphop
    The Notorious B.I.G. | Juicy | hiphop
    The Notorious B.I.G. | Mo Money Mo Problems | hiphop
    The Offspring | Pretty Fly (For a White Guy) | rock
    The Offspring | The Kids Aren't Alright | rock
    The Offspring | Why Don't You Get a Job? | rock
    The Prodigy | Breathe | dance
    The Prodigy | Firestarter | dance
    The Smashing Pumpkins | 1979 | rock
    The Verve | Bitter Sweet Symphony | rock
    Third Eye Blind | Semi-Charmed Life | rock
    TLC | No Scrubs | soul
    TLC | Waterfalls | soul
    TLC | Creep | soul
    Toni Braxton | Un-Break My Heart | soul
    Vanilla Ice | Ice Ice Baby | hiphop
    Vengaboys | Boom, Boom, Boom, Boom!! | dance
    Vengaboys | We're Going to Ibiza | dance
    Vengaboys | We Like to Party! (The Vengabus) | dance
    Warren G | Regulate | hiphop
    Wet Wet Wet | Love Is All Around | pop
    Whigfield | Saturday Night | dance
    Whitney Houston | I Will Always Love You | soul
    Whitney Houston | I Have Nothing | soul
    Will Smith | Gettin' Jiggy Wit It | hiphop
    Will Smith | Men in Black | hiphop
    Will Smith | Miami | hiphop
    Wu-Tang Clan | C.R.E.A.M. (Cash Rules Everything Around Me) | hiphop`,
  "2000s": `
    3 Doors Down | Kryptonite | rock
    50 Cent | In Da Club | hiphop
    50 Cent | Candy Shop | hiphop
    50 Cent | P.I.M.P. | hiphop
    50 Cent | 21 Questions | hiphop
    Aaliyah | Try Again | soul
    Adele | Chasing Pavements | pop
    Afroman | Because I Got High | hiphop
    Akon | Lonely | pop
    Akon | Smack That | pop
    Akon | Right Now (Na Na Na) | pop
    Alcazar | Crying at the Discoteque | dance
    Alicia Keys | If I Ain't Got You | soul
    Alicia Keys | Fallin' | soul
    Alicia Keys | No One | soul
    Alizée | Moi... Lolita | pop
    Amy Macdonald | This Is the Life | pop
    Amy Winehouse | Back to Black | soul
    Amy Winehouse | Rehab | soul
    Amy Winehouse | Valerie | soul
    Anastacia | I'm Outta Love | pop
    Anastacia | Left Outside Alone | pop
    Arctic Monkeys | I Bet You Look Good on the Dancefloor | rock
    Ashanti | Foolish | soul
    Avril Lavigne | Complicated | rock
    Avril Lavigne | Sk8er Boi | rock
    Avril Lavigne | Girlfriend | rock
    Avril Lavigne | My Happy Ending | rock
    Avril Lavigne | I'm with You | rock
    Avril Lavigne | When You're Gone | rock
    Basshunter | Now You're Gone | dance
    Basshunter | Boten Anna | dance
    Benny Benassi | Satisfaction | dance
    Beyoncé | Crazy in Love | soul
    Beyoncé | Single Ladies (Put a Ring on It) | soul
    Beyoncé | Halo | soul
    Beyoncé | Irreplaceable | soul
    Beyoncé | If I Were a Boy | soul
    Black Eyed Peas, The Black Eyed Peas | I Gotta Feeling | dance
    Black Eyed Peas, The Black Eyed Peas | Where Is the Love? | hiphop
    Black Eyed Peas, The Black Eyed Peas | Pump It | hiphop
    Black Eyed Peas, The Black Eyed Peas | Let's Get It Started | hiphop
    Black Eyed Peas, The Black Eyed Peas | My Humps | hiphop
    Black Eyed Peas, The Black Eyed Peas | Boom Boom Pow | hiphop
    Black Eyed Peas, The Black Eyed Peas | Shut Up | hiphop
    Black Eyed Peas, The Black Eyed Peas | Meet Me Halfway | hiphop
    blink-182 | I Miss You | rock
    Bob Sinclar | Love Generation | dance
    Bon Iver | Skinny Love | country
    Bon Jovi | It's My Life | rock
    Bowling For Soup | 1985 | rock
    Britney Spears | Toxic | pop
    Britney Spears | Oops!... I Did It Again | pop
    Britney Spears | Womanizer | pop
    Britney Spears | Gimme More | pop
    Britney Spears | Circus | pop
    Britney Spears | Everytime | pop
    Carrie Underwood | Before He Cheats | country
    Cascada | Everytime We Touch | dance
    Chamillionaire | Ridin' | hiphop
    Chris Brown | With You | soul
    Christina Aguilera | Beautiful | pop
    Christina Aguilera | Candyman | pop
    Christina Aguilera | Fighter | pop
    Coldplay | Viva la Vida | rock
    Coldplay | Yellow | rock
    Coldplay | Clocks | rock
    Coldplay | Fix You | rock
    Coldplay | The Scientist | rock
    Coldplay | Speed of Sound | rock
    Corinne Bailey Rae | Put Your Records On | soul
    Craig David | 7 Days | soul
    Crazy Frog | Axel F | dance
    Crazy Town | Butterfly | rock
    Daft Punk | One More Time | dance
    Daft Punk | Harder, Better, Faster, Stronger | dance
    Daft Punk | Digital Love | dance
    Daniel Powter | Bad Day | pop
    David Guetta | When Love Takes Over | dance
    David Guetta | Sexy Bitch | dance
    Destiny's Child | Survivor | soul
    Destiny's Child | Bootylicious | soul
    Destiny's Child | Lose My Breath | soul
    Dido | White Flag | pop
    Disturbed | Down with the Sickness | rock
    Dizzee Rascal | Bonkers | hiphop
    DJ Ötzi | Hey Baby | dance
    DMX | X Gon' Give It To Ya | hiphop
    Duffy | Mercy | pop
    Edward Maya | Stereo Love | dance
    Eminem | Lose Yourself | hiphop
    Eminem | The Real Slim Shady | hiphop
    Eminem | Without Me | hiphop
    Eminem | Stan | hiphop
    Eminem | Mockingbird | hiphop
    Eminem | Just Lose It | hiphop
    Eminem | Cleanin' Out My Closet | hiphop
    Eminem | Like Toy Soldiers | hiphop
    Eminem | When I'm Gone | hiphop
    Enrique Iglesias | Hero | pop
    Eric Prydz | Call on Me | dance
    Estelle | American Boy | soul
    Evanescence | Bring Me to Life | rock
    Evanescence | My Immortal | rock
    Evanescence | Going Under | rock
    Fall Out Boy | Sugar, We're Goin Down | rock
    Fall Out Boy | Thnks fr th Mmrs | rock
    Fall Out Boy | Dance, Dance | rock
    Fedde Le Grand | Put Your Hands Up for Detroit | dance
    Fergie | Big Girls Don't Cry (Personal) | hiphop
    Fergie | Fergalicious | hiphop
    Flo Rida | Low | hiphop
    Flo Rida | Right Round | hiphop
    Foo Fighters | The Pretender | rock
    Foo Fighters | Best of You | rock
    Fort Minor | Remember the Name | hiphop
    Franz Ferdinand | Take Me Out | rock
    Gigi D'Agostino | L'Amour toujours | dance
    Gnarls Barkley | Crazy | soul
    Good Charlotte | Lifestyles of the Rich & Famous | rock
    Good Charlotte | The Anthem | rock
    Gorillaz | Feel Good Inc. | rock
    Gorillaz | Clint Eastwood | rock
    Green Day | Boulevard of Broken Dreams | rock
    Green Day | American Idiot | rock
    Green Day | Wake Me Up When September Ends | rock
    Green Day | Holiday | rock
    Green Day | 21 Guns | rock
    Groove Coverage | God Is a Girl | dance
    Groove Coverage | Poison | dance
    Gwen Stefani | Hollaback Girl | pop
    Gwen Stefani | The Sweet Escape | pop
    Gym Class Heroes | Cupid's Chokehold / Breakfast in America | hiphop
    Hoobastank | The Reason | rock
    Jack Johnson | Better Together | country
    James Blunt | You're Beautiful | pop
    Jason Derulo | Whatcha Say | pop
    Jason Mraz | I'm Yours | pop
    JAY-Z | 99 Problems | hiphop
    JAY-Z | Empire State of Mind | hiphop
    Jennifer Lopez | Let's Get Loud | pop
    Jennifer Lopez | Jenny from the Block | pop
    Jet | Are You Gonna Be My Girl | rock
    Jimmy Eat World | The Middle | rock
    John Legend | Ordinary People | soul
    Johnny Cash | Hurt | country
    Juanes | La Camisa Negra | pop
    Justice | D.A.N.C.E. | dance
    Justin Timberlake | Cry Me a River | pop
    Justin Timberlake | SexyBack | pop
    Justin Timberlake | Rock Your Body | pop
    Justin Timberlake | What Goes Around... Comes Around | pop
    Kanye West | Gold Digger | hiphop
    Kanye West | Stronger | hiphop
    Kanye West | Heartless | hiphop
    Kanye West | Flashing Lights | hiphop
    Kanye West | Homecoming | hiphop
    Katy Perry | Hot n Cold | pop
    Katy Perry | I Kissed a Girl | pop
    Keane | Somewhere Only We Know | rock
    Kelis | Milkshake | soul
    Kelly Clarkson | Since U Been Gone | pop
    Kelly Clarkson | Because of You | pop
    Kelly Clarkson | Breakaway | pop
    Kevin Lyttle | Turn Me On | soul
    Kid Cudi | Day 'N' Nite | hiphop
    Kings Of Leon | Sex on Fire | rock
    Kings Of Leon | Use Somebody | rock
    KT Tunstall | Suddenly I See | pop
    Kylie Minogue | Can't Get You Out of My Head | dance
    Lady A, Lady Antebellum | Need You Now | country
    Lady Gaga | Poker Face | pop
    Lady Gaga | Bad Romance | pop
    Lady Gaga | Just Dance | pop
    Lady Gaga | Paparazzi | pop
    Lady Gaga | Telephone | pop
    Las Ketchup | The Ketchup Song (Aserejé) | pop
    Leona Lewis | Bleeding Love | pop
    Lil Jon & The East Side Boyz | Get Low | hiphop
    Lil Wayne | Lollipop | hiphop
    Lily Allen | Smile | pop
    Limp Bizkit | Rollin' (Air Raid Vehicle) | rock
    Linkin Park | In the End | rock
    Linkin Park | Numb | rock
    Linkin Park | What I've Done | rock
    Linkin Park | Faint | rock
    Linkin Park | Breaking the Habit | rock
    Linkin Park | Crawling | rock
    Linkin Park | New Divide | rock
    M.I.A. | Paper Planes | hiphop
    Macy Gray | I Try | soul
    Madonna | Hung Up | pop
    Mariah Carey | We Belong Together | soul
    Maroon 5 | This Love | pop
    Maroon 5 | She Will Be Loved | pop
    Mary J. Blige | Family Affair | soul
    MGMT | Electric Feel | dance
    Michelle Branch | Everywhere | pop
    Mika | Relax, Take It Easy | pop
    Mika | Grace Kelly | pop
    Miley Cyrus | Party in the U.S.A. | pop
    Miley Cyrus | The Climb | pop
    Missy Elliott | Get Ur Freak On | hiphop
    Missy Elliott | Work It | hiphop
    Modjo | Lady (Hear Me Tonight) | dance
    Moloko | Sing It Back | dance
    Muse | Supermassive Black Hole | rock
    Muse | Uprising | rock
    Muse | Starlight | rock
    My Chemical Romance | Welcome to the Black Parade | rock
    My Chemical Romance | Teenagers | rock
    My Chemical Romance | Helena | rock
    Natasha Bedingfield | Unwritten | pop
    Ne-Yo | So Sick | soul
    Ne-Yo | Closer | soul
    Ne-Yo | Miss Independent | soul
    Nelly | Hot in Herre | hiphop
    Nelly | Ride Wit Me | hiphop
    Nelly | Dilemma | hiphop
    Nelly Furtado | Maneater | pop
    Nelly Furtado | I'm Like a Bird | pop
    Nelly Furtado | Promiscuous | pop
    Nelly Furtado | Say It Right | pop
    Nickelback | How You Remind Me | rock
    Nickelback | Rockstar | rock
    Nickelback | Photograph | rock
    Norah Jones | Don't Know Why | soul
    O-Zone | Dragostea Din Tei | dance | Numa Numa
    OutKast | Hey Ya! | hiphop
    OutKast | Ms. Jackson | hiphop
    OutKast | Roses | hiphop
    Owl City | Fireflies | pop
    P!nk | So What | pop
    P!nk | Get the Party Started | pop
    P!nk | Who Knew | pop
    P!nk | Just Like a Pill | pop
    Panic! At The Disco | I Write Sins Not Tragedies | rock
    Papa Roach | Last Resort | rock
    Paramore | Misery Business | rock
    Paramore | Decode | rock
    Plain White T's | Hey There Delilah | rock
    Queens Of The Stone Age | No One Knows | rock
    Rascal Flatts | Life Is a Highway | country
    Rascal Flatts | What Hurts the Most | country
    Reamonn | Supergirl | rock
    Red Hot Chili Peppers | Can't Stop | rock
    Red Hot Chili Peppers | By the Way | rock
    Red Hot Chili Peppers | Snow (Hey Oh) | rock
    Red Hot Chili Peppers | Dani California | rock
    Rihanna | Umbrella | pop
    Rihanna | Don't Stop the Music | dance
    Rihanna | Disturbia | pop
    Rihanna | SOS | pop
    Rihanna | Pon de Replay | pop
    Rihanna | Rude Boy | pop
    Robbie Williams | Feel | pop
    Robbie Williams | Rock DJ | pop
    Ronan Keating | When You Say Nothing at All | pop
    Sara Bareilles | Love Song | pop
    Sean Kingston | Beautiful Girls | pop
    Sean Paul | Get Busy | soul
    Sean Paul | Temperature | soul
    Shaggy | It Wasn't Me | soul
    Shaggy | Angel | soul
    Shakira | Hips Don't Lie | pop
    Shakira | Whenever, Wherever | pop
    Shakira | She Wolf | pop
    Shakira | Waka Waka (This Time for Africa) | pop
    Simple Plan | Welcome to My Life | rock
    Simple Plan | Perfect | rock
    Slipknot | Duality | rock
    Slipknot | Psychosocial | rock
    Snoop Dogg | Drop It Like It's Hot | hiphop
    Snow Patrol | Chasing Cars | rock
    Sophie Ellis-Bextor | Murder on the Dancefloor | pop
    Soulja Boy, Soulja Boy Tell'em | Crank That (Soulja Boy) | hiphop
    Soulja Boy, Soulja Boy Tell'em | Kiss Me Thru the Phone | hiphop
    Spiller | Groovejet (If This Ain't Love) | dance
    Sugababes | Push the Button | pop
    Sum 41 | Fat Lip | rock
    Sum 41 | In Too Deep | rock
    Sunrise Avenue | Fairytale Gone Bad | rock
    System of a Down | Chop Suey! | rock
    System of a Down | Toxicity | rock
    t.A.T.u. | All the Things She Said | pop
    T.I. | Live Your Life | hiphop
    T.I. | Whatever You Like | hiphop
    Taylor Swift | Love Story | country
    Taylor Swift | You Belong with Me | country
    The All-American Rejects | Gives You Hell | rock
    The All-American Rejects | Dirty Little Secret | rock
    The Fray | How to Save a Life | rock
    The Killers | Mr. Brightside | rock
    The Killers | Somebody Told Me | rock
    The Killers | When You Were Young | rock
    The Killers | Human | rock
    The Pussycat Dolls | Don't Cha | pop
    The Pussycat Dolls | Buttons | pop
    The Rasmus | In the Shadows | rock
    The Strokes | Last Nite | rock
    The Ting Tings | That's Not My Name | pop
    The White Stripes | Seven Nation Army | rock
    Three Days Grace | I Hate Everything About You | rock
    Three Days Grace | Animal I Have Become | rock
    Timbaland | Apologize | pop
    Timbaland | The Way I Are | hiphop
    Timbaland | Give It to Me | hiphop
    Train | Hey, Soul Sister | pop
    Train | Drops of Jupiter (Tell Me) | pop
    U2 | Beautiful Day | rock
    Usher | Yeah! | soul
    Usher | U Got It Bad | soul
    Usher | DJ Got Us Fallin' in Love | soul
    Vanessa Carlton | A Thousand Miles | pop
    Westlife | You Raise Me Up | pop
    Wheatus | Teenage Dirtbag | rock
    Yolanda Be Cool | We No Speak Americano | dance`,
  "2010s": `
    5 Seconds of Summer | She Looks So Perfect | rock
    5 Seconds of Summer | Youngblood | rock
    Adele | Rolling in the Deep | pop
    Adele | Someone Like You | pop
    Adele | Hello | pop
    Adele | Set Fire to the Rain | pop
    Adele | Skyfall | pop
    Adele | Send My Love (To Your New Lover) | pop
    Adele | When We Were Young | pop
    Alan Walker | Faded | dance
    Alan Walker | Alone | dance
    Alessia Cara | Scars To Your Beautiful | pop
    Alexandra Stan | Mr. Saxobeat | dance
    Aloe Blacc | I Need a Dollar | soul
    Alvaro Soler | Sofia | pop
    American Authors | Best Day of My Life | pop
    Arctic Monkeys | Do I Wanna Know? | rock
    Arctic Monkeys | Why'd You Only Call Me When You're High? | rock
    Arctic Monkeys | I Wanna Be Yours | rock
    Ariana Grande | thank u, next | pop
    Ariana Grande | 7 rings | pop
    Ariana Grande | Problem | pop
    Ariana Grande | Side To Side | pop
    Ariana Grande | Break Free | pop
    Ariana Grande | no tears left to cry | pop
    Ariana Grande | Into You | pop
    Ava Max | Sweet but Psycho | pop
    Avicii | Wake Me Up | dance
    Avicii | Levels | dance
    Avicii | Hey Brother | dance
    Avicii | Waiting for Love | dance
    Avicii | The Nights | dance
    Avicii | Addicted To You | dance
    Avicii | Without You | dance
    AWOLNATION | Sail | rock
    B.o.B | Airplanes | hiphop
    B.o.B | Nothin' on You | hiphop
    Baauer | Harlem Shake | hiphop
    Bastille | Pompeii | rock
    Beyoncé | Love On Top | soul
    Beyoncé | Run the World (Girls) | soul
    Beyoncé | Drunk in Love | soul
    Beyoncé | Formation | soul
    Big Shaq | Man's Not Hot | hiphop
    Billie Eilish | bad guy | pop
    Billie Eilish | lovely | pop
    Billie Eilish | when the party's over | pop
    Billie Eilish | ocean eyes | pop
    BLACKPINK | DDU-DU DDU-DU | pop
    BLACKPINK | Kill This Love | pop
    Bruno Mars | Just the Way You Are | pop
    Bruno Mars | Locked Out of Heaven | pop
    Bruno Mars | Grenade | pop
    Bruno Mars | When I Was Your Man | pop
    Bruno Mars | The Lazy Song | pop
    Bruno Mars | 24K Magic | soul
    Bruno Mars | That's What I Like | soul
    Bruno Mars | Treasure | pop
    Bruno Mars | Marry You | pop
    Bruno Mars | Finesse | soul
    Cage The Elephant | Ain't No Rest for the Wicked | rock
    Calvin Harris | Summer | dance
    Calvin Harris | Feel So Close | dance
    Calvin Harris | This Is What You Came For | dance
    Calvin Harris | One Kiss | dance
    Calvin Harris | How Deep Is Your Love | dance
    Calvin Harris | Outside | dance
    Camila Cabello | Havana | pop
    Capital Cities | Safe and Sound | pop
    Cardi B | Bodak Yellow | hiphop
    Cardi B | I Like It | hiphop
    Carly Rae Jepsen | Call Me Maybe | pop
    CeeLo Green | Forget You | soul
    Charlie Puth | Attention | pop
    Charlie Puth | We Don't Talk Anymore | pop
    Charlie Puth | One Call Away | pop
    Childish Gambino | Redbone | soul
    Childish Gambino | This Is America | hiphop
    Chris Stapleton | Tennessee Whiskey | country
    Christina Perri | A Thousand Years | pop
    Christina Perri | Jar of Hearts | pop
    Clean Bandit | Rather Be | dance
    Clean Bandit | Rockabye | dance
    Clean Bandit | Symphony | dance
    Coldplay | Paradise | rock
    Coldplay | A Sky Full of Stars | rock
    Coldplay | Hymn for the Weekend | rock
    Coldplay | Adventure of a Lifetime | rock
    Daft Punk, Pharrell Williams | Get Lucky | dance
    Dan + Shay | Tequila | country
    David Guetta, Sia | Titanium | dance
    David Guetta | Without You | dance
    David Guetta | Turn Me On | dance
    David Guetta | Memories | dance
    Dean Lewis | Be Alright | pop
    Demi Lovato | Sorry Not Sorry | pop
    Demi Lovato | Cool for the Summer | pop
    Desiigner | Panda | hiphop
    Disclosure | Latch | dance
    Disturbed | The Sound of Silence | rock
    DJ Khaled | I'm the One | hiphop
    DJ Khaled | Wild Thoughts | hiphop
    DJ Snake | Turn Down for What | dance
    DJ Snake | Let Me Love You | dance
    DJ Snake | Taki Taki | dance
    Drake | Hotline Bling | hiphop
    Drake | God's Plan | hiphop
    Drake | In My Feelings | hiphop
    Drake | One Dance | hiphop
    Drake | Started From the Bottom | hiphop
    Drake | Nice For What | hiphop
    Drake | Hold On, We're Going Home | hiphop
    Drake | Passionfruit | hiphop
    Dua Lipa | New Rules | pop
    Dua Lipa | IDGAF | pop
    Duke Dumont | Ocean Drive | dance
    Duncan Laurence | Arcade | pop
    Dynoro, Gigi D'Agostino | In My Mind | dance
    Ed Sheeran | Shape of You | pop
    Ed Sheeran | Perfect | pop
    Ed Sheeran | Thinking Out Loud | pop
    Ed Sheeran | Photograph | pop
    Ed Sheeran | Castle on the Hill | pop
    Ed Sheeran | The A Team | pop
    Ed Sheeran | Galway Girl | pop
    Ed Sheeran | Sing | pop
    Ed Sheeran | I See Fire | pop
    Ellie Goulding | Love Me Like You Do | pop
    Ellie Goulding | Burn | pop
    Ellie Goulding | Lights | pop
    Eminem | Love The Way You Lie | hiphop
    Eminem | Not Afraid | hiphop
    Eminem | The Monster | hiphop
    Eminem | Rap God | hiphop
    Enrique Iglesias | Bailando | pop
    Enrique Iglesias | I Like It | pop
    Example | Changed the Way You Kiss Me | dance
    Fall Out Boy | Centuries | rock
    Fall Out Boy | My Songs Know What You Did in the Dark (Light Em Up) | rock
    Far East Movement | Like a G6 | dance
    Felix Jaehn | Ain't Nobody (Loves Me Better) | dance
    Fetty Wap | Trap Queen | hiphop
    Fifth Harmony | Work from Home | pop
    Flo Rida | Whistle | hiphop
    Flo Rida | Good Feeling | hiphop
    Flo Rida | Wild Ones | hiphop
    Florence + The Machine | Dog Days Are Over | rock
    Florida Georgia Line | Cruise | country
    Foster The People | Pumped Up Kicks | rock
    Frank Ocean | Thinkin Bout You | soul
    fun. | We Are Young | pop
    Future | Mask Off | hiphop
    George Ezra | Budapest | country
    George Ezra | Shotgun | country
    George Ezra | Paradise | country
    George Ezra | Blame It on Me | country
    Gotye | Somebody That I Used to Know | pop
    Halsey | Without Me | pop
    Harry Styles | Watermelon Sugar | pop
    Harry Styles | Sign of the Times | pop
    Harry Styles | Adore You | pop
    Hozier | Take Me to Church | rock
    Hugh Jackman | The Greatest Show | pop
    Icona Pop | I Love It | dance
    Idina Menzel | Let It Go | pop
    Iggy Azalea | Fancy | hiphop
    Imagine Dragons | Radioactive | rock
    Imagine Dragons | Believer | rock
    Imagine Dragons | Demons | rock
    Imagine Dragons | Thunder | rock
    Imagine Dragons | Whatever It Takes | rock
    Imagine Dragons | It's Time | rock
    Imagine Dragons | Natural | rock
    Imagine Dragons | Bad Liar | rock
    Indila | Dernière danse | pop
    J Balvin | Mi Gente | pop
    J. Cole | No Role Modelz | hiphop
    James Arthur | Say You Won't Let Go | pop
    James Bay | Hold Back the River | country
    Jason Derulo | Talk Dirty | soul
    Jason Derulo | Wiggle | soul
    Jason Derulo | Want to Want Me | soul
    Jason Derulo | Swalla | soul
    Jax Jones | You Don't Know Me | dance
    Jessie J | Price Tag | pop
    Jessie J | Domino | pop
    John Legend | All of Me | soul
    Jonas Brothers | Sucker | pop
    Juice WRLD | Lucid Dreams | hiphop
    Justin Bieber | Baby | pop
    Justin Bieber | Sorry | pop
    Justin Bieber | Love Yourself | pop
    Justin Bieber | What Do You Mean? | pop
    Justin Bieber | Boyfriend | pop
    Justin Bieber | Never Say Never | pop
    Justin Timberlake | Can't Stop the Feeling! | pop
    KALEO | Way Down We Go | rock
    Kanye West | POWER | hiphop
    Kanye West | All Of The Lights | hiphop
    Katy Perry | Firework | pop
    Katy Perry | Roar | pop
    Katy Perry | California Gurls | pop
    Katy Perry | Dark Horse | pop
    Katy Perry | Last Friday Night (T.G.I.F.) | pop
    Katy Perry | Teenage Dream | pop
    Katy Perry | E.T. | pop
    Katy Perry | Part Of Me | pop
    Kendrick Lamar | HUMBLE. | hiphop
    Kendrick Lamar | Swimming Pools (Drank) | hiphop
    Kendrick Lamar | DNA. | hiphop
    Kendrick Lamar | Alright | hiphop
    Kendrick Lamar | All The Stars | hiphop
    Kesha, Ke$ha | TiK ToK | pop
    Kesha, Ke$ha | Die Young | pop
    Kesha, Ke$ha | We R Who We R | pop
    Khalid | Location | soul
    Khalid | Young Dumb & Broke | soul
    Kiesza | Hideaway | dance
    Klingande | Jubel | dance
    Kygo | Firestone | dance
    Kygo | It Ain't Me | dance
    Kygo | Stole the Show | dance
    Lady Gaga | Born This Way | pop
    Lady Gaga | Shallow | pop
    Lady Gaga | Applause | pop
    Lady Gaga | Judas | pop
    Lana Del Rey | Summertime Sadness | pop
    Lana Del Rey | Video Games | pop
    Lana Del Rey | Young and Beautiful | pop
    Lana Del Rey | Born to Die | pop
    Lena | Satellite | pop
    Lewis Capaldi | Someone You Loved | pop
    Lil Nas X | Old Town Road | hiphop
    Lil Pump | Gucci Gang | hiphop
    Lil Uzi Vert | XO Tour Llif3 | hiphop
    Lilly Wood & The Prick | Prayer in C | dance
    Linkin Park | Burn It Down | rock
    Little Mix | Black Magic | pop
    Lizzo | Truth Hurts | soul
    Lizzo | Good as Hell | soul
    LMFAO | Party Rock Anthem | dance
    LMFAO | Sexy and I Know It | dance
    Logic | 1-800-273-8255 | hiphop
    Lord Huron | The Night We Met | country
    Lorde | Royals | pop
    Loreen | Euphoria | pop
    Lost Frequencies | Are You with Me | dance
    Lost Frequencies | Reality | dance
    Luis Fonsi, Daddy Yankee | Despacito | pop
    Lukas Graham | 7 Years | pop
    Luke Combs | Beautiful Crazy | country
    Lykke Li | I Follow Rivers | dance
    Macklemore & Ryan Lewis, Macklemore, Ryan Lewis | Thrift Shop | hiphop
    Macklemore & Ryan Lewis, Macklemore, Ryan Lewis | Can't Hold Us | hiphop
    MAGIC! | Rude | pop
    Major Lazer | Lean On | dance
    Major Lazer | Light It Up | dance
    Major Lazer | Cold Water | dance
    Mark Ronson, Bruno Mars | Uptown Funk | soul
    Maroon 5 | Moves Like Jagger | pop
    Maroon 5 | Sugar | pop
    Maroon 5 | Payphone | pop
    Maroon 5 | Girls Like You | pop
    Maroon 5 | Animals | pop
    Maroon 5 | Memories | pop
    Marshmello | Happier | dance
    Marshmello | Alone | dance
    Marshmello | Silence | dance
    Martin Garrix | Animals | dance
    Meduza | Piece Of Your Heart | dance
    Meghan Trainor | All About That Bass | pop
    Michel Teló | Ai Se Eu Te Pego | pop
    Migos | Bad and Boujee | hiphop
    Miguel | Adorn | soul
    Miley Cyrus | Wrecking Ball | pop
    Miley Cyrus | We Can't Stop | pop
    Milky Chance | Stolen Dance | pop
    Mr. Probz | Waves | pop
    Mumford & Sons | I Will Wait | country
    Mumford & Sons | Little Lion Man | country
    Nicki Minaj | Super Bass | hiphop
    Nicki Minaj | Starships | hiphop
    Nicki Minaj | Anaconda | hiphop
    Of Monsters and Men | Little Talks | country
    Olly Murs | Troublemaker | pop
    OMI | Cheerleader | dance
    One Direction | What Makes You Beautiful | pop
    One Direction | Story of My Life | pop
    One Direction | One Thing | pop
    One Direction | Drag Me Down | pop
    One Direction | Best Song Ever | pop
    OneRepublic | Counting Stars | pop
    OneRepublic | Secrets | pop
    Panic! At The Disco | High Hopes | rock
    Passenger | Let Her Go | country
    Pharrell Williams | Happy | pop
    Phillip Phillips | Home | country
    Pitbull | Timber | hiphop
    Pitbull | Give Me Everything | hiphop
    Pitbull | Hotel Room Service | hiphop
    Pitbull | I Know You Want Me (Calle Ocho) | hiphop
    Pitbull | Fireball | hiphop
    Portugal. The Man | Feel It Still | rock
    Post Malone | rockstar | hiphop
    Post Malone, Swae Lee | Sunflower | hiphop
    Post Malone | Circles | hiphop
    Post Malone | Better Now | hiphop
    Post Malone | Congratulations | hiphop
    Post Malone | Psycho | hiphop
    PSY | Gangnam Style | pop
    Rae Sremmurd | Black Beatles | hiphop
    Rag'n'Bone Man | Human | pop
    Rihanna | We Found Love | dance
    Rihanna | Diamonds | pop
    Rihanna | Work | pop
    Rihanna | Only Girl (In the World) | pop
    Rihanna | S&M | pop
    Rihanna | Stay | pop
    Rihanna | Where Have You Been | pop
    Robin Schulz | Sugar | dance
    Sam Smith | Stay with Me | pop
    Sam Smith | I'm Not The Only One | pop
    Sam Smith | Too Good At Goodbyes | pop
    Sean Paul | No Lie | soul
    Selena Gomez | Come & Get It | pop
    Selena Gomez | Lose You To Love Me | pop
    Shawn Mendes | Stitches | pop
    Shawn Mendes, Camila Cabello | Señorita | pop
    Shawn Mendes | Treat You Better | pop
    Shawn Mendes | There's Nothing Holdin' Me Back | pop
    Sia | Chandelier | pop
    Sia | Cheap Thrills | pop
    Sia | Elastic Heart | pop
    Sia | Unstoppable | pop
    Silentó | Watch Me (Whip / Nae Nae) | hiphop
    Stromae | Alors on danse | pop
    Stromae | Papaoutai | pop
    Swedish House Mafia | Don't You Worry Child | dance
    Swedish House Mafia | Save the World | dance
    Taio Cruz | Dynamite | pop
    Tame Impala | The Less I Know The Better | rock
    Taylor Swift | Shake It Off | pop
    Taylor Swift | Blank Space | pop
    Taylor Swift | I Knew You Were Trouble. | pop
    Taylor Swift | Look What You Made Me Do | pop
    Taylor Swift | Cruel Summer | pop
    Taylor Swift | We Are Never Ever Getting Back Together | pop
    Taylor Swift | Bad Blood | pop
    Taylor Swift | Style | pop
    Taylor Swift | Lover | pop
    The Black Keys | Lonely Boy | rock
    The Chainsmokers | Closer | dance
    The Chainsmokers | Don't Let Me Down | dance
    The Chainsmokers | Something Just Like This | dance
    The Chainsmokers | Paris | dance
    The Lumineers | Ho Hey | country
    The Lumineers | Ophelia | country
    The Neighbourhood | Sweater Weather | rock
    The Script | Hall of Fame | pop
    The Wanted | Glad You Came | pop
    The Weeknd | Can't Feel My Face | soul
    The Weeknd | Starboy | soul
    The Weeknd | The Hills | soul
    The Weeknd | I Feel It Coming | soul
    The Weeknd | Earned It | soul
    The Weeknd | Call Out My Name | soul
    Tones and I | Dance Monkey | pop
    Tove Lo | Habits (Stay High) | pop
    Travis Scott | SICKO MODE | hiphop
    Travis Scott | goosebumps | hiphop
    Twenty One Pilots | Stressed Out | rock
    Twenty One Pilots | Ride | rock
    Twenty One Pilots | Heathens | rock
    Twenty One Pilots | Car Radio | rock
    Tyler, The Creator | EARFQUAKE | hiphop
    Tyler, The Creator | See You Again | hiphop
    Vance Joy | Riptide | country
    Walk the Moon | Shut Up and Dance | rock
    Wiz Khalifa, Charlie Puth | See You Again | hiphop
    Wiz Khalifa | Black and Yellow | hiphop
    Wiz Khalifa | Young, Wild & Free | hiphop
    X Ambassadors | Renegades | rock
    XXXTENTACION | SAD! | hiphop
    XXXTENTACION | Moonlight | hiphop
    Zara Larsson | Lush Life | pop
    Zayn | PILLOWTALK | pop
    Zedd | Clarity | dance
    Zedd | The Middle | dance
    Zedd | Stay | dance`,
  "2020s": `
    24kGoldn | Mood | hiphop
    ACRAZE | Do It To It | dance
    Addison Rae | Diet Pepsi | pop
    Adele | Easy On Me | pop
    Alex Warren | Ordinary | pop
    Ariana Grande | positions | pop
    Ariana Grande | yes, and? | pop
    Ariana Grande | we can't be friends (wait for your love) | pop
    Artemas | i like the way you kiss me | pop
    ATB | Your Love (9PM) | dance
    Ava Max | Kings & Queens | pop
    Ayra Starr | Rush | soul
    Bad Bunny | Tití Me Preguntó | pop
    Bad Bunny | DtMF | pop
    Bad Bunny | Me Porto Bonito | pop
    Bad Bunny | DÁKITI | pop
    Benson Boone | Beautiful Things | pop
    Benson Boone | In The Stars | pop
    Beyoncé | TEXAS HOLD 'EM | country
    Beyoncé | CUFF IT | soul
    Beyoncé | BREAK MY SOUL | dance
    Billie Eilish | BIRDS OF A FEATHER | pop
    Billie Eilish | What Was I Made For? | pop
    Billie Eilish | Happier Than Ever | pop
    Billie Eilish | Therefore I Am | pop
    Billie Eilish | LUNCH | pop
    Billie Eilish | WILDFLOWER | pop
    BLACKPINK | How You Like That | pop
    BLACKPINK | Pink Venom | pop
    Bruno Mars, Silk Sonic | Leave The Door Open | soul
    BTS | Dynamite | pop
    BTS | Butter | pop
    Burna Boy | Last Last | soul
    Calvin Harris | Miracle | dance
    Cardi B | WAP | hiphop
    cassö, RAYE | Prada | dance
    Central Cee, Dave | Sprinter | hiphop
    Central Cee | Doja | hiphop
    Chappell Roan | Good Luck, Babe! | pop
    Chappell Roan | Pink Pony Club | pop
    Chappell Roan | HOT TO GO! | pop
    Charli xcx | 360 | pop
    Charli xcx | Apple | pop
    CKay | love nwantiti (ah ah ah) | soul
    Coi Leray | Players | hiphop
    Coldplay | My Universe | rock
    Coldplay | Higher Power | rock
    Conan Gray | Heather | pop
    DaBaby | ROCKSTAR | hiphop
    Dasha | Austin (Boots Stop Workin') | country
    David Guetta, Bebe Rexha | I'm Good (Blue) | dance
    David Guetta | Baby Don't Hurt Me | dance
    Djo | End of Beginning | rock
    Doechii | DENIAL IS A RIVER | hiphop
    Doja Cat | Say So | pop
    Doja Cat | Paint The Town Red | hiphop
    Doja Cat | Kiss Me More | pop
    Doja Cat | Woman | pop
    Drake | Laugh Now Cry Later | hiphop
    Drake | NOKIA | hiphop
    Dua Lipa | Levitating | pop
    Dua Lipa | Don't Start Now | pop
    Dua Lipa | Houdini | pop
    Dua Lipa | Physical | pop
    Dua Lipa | Dance The Night | pop
    Ed Sheeran | Bad Habits | pop
    Ed Sheeran | Shivers | pop
    Ed Sheeran | Azizam | pop
    Electric Callboy | We Got the Moves | rock
    Electric Callboy | Hypa Hypa | rock
    Electric Callboy | Pump It | rock
    Eliza Rose | B.O.T.A. (Baddest Of Them All) | dance
    Elton John, Dua Lipa | Cold Heart | dance
    Eminem | Houdini | hiphop
    Eminem | Godzilla | hiphop
    Falling In Reverse | Popular Monster | rock
    Farruko | Pepas | pop
    FIFTY FIFTY | Cupid | pop
    FloyyMenor, Cris MJ | Gata Only | pop
    Fontaines D.C. | Favourite | rock
    Foo Fighters | Rescued | rock
    Fred again.. | Marea (We've Lost Dancing) | dance
    Future | WAIT FOR U | hiphop
    Gayle | abcdefu | pop
    GIVĒON | Heartbreak Anniversary | soul
    Glass Animals | Heat Waves | rock
    Gracie Abrams | That's So True | pop
    Gracie Abrams | I Love You, I'm Sorry | pop
    Harry Styles | As It Was | pop
    Harry Styles | Late Night Talking | pop
    Hozier | Too Sweet | rock
    HUGEL | Morenita | dance
    HUNTR/X | Golden | pop
    Imagine Dragons | Enemy | rock
    Imagine Dragons | Bones | rock
    Imanbek, SAINt JHN | Roses | dance
    Jack Harlow | First Class | hiphop
    Jack Harlow | Lovin On Me | hiphop
    Jack Harlow | WHATS POPPIN | hiphop
    Jelly Roll | Need A Favor | country
    Jelly Roll | Son Of A Sinner | country
    Joel Corry, MNEK | Head & Heart | dance
    Joel Corry | Lonely | dance
    Joost | Europapa | pop
    Jung Kook | Seven | pop
    Justin Bieber | Peaches | pop
    Justin Bieber | Ghost | pop
    Justin Bieber | DAISIES | pop
    JVKE | golden hour | pop
    Käärijä | Cha Cha Cha | pop
    Kali Uchis | telepatía | soul
    KAROL G | Si Antes Te Hubiera Conocido | pop
    KAROL G | PROVENZA | pop
    KAROL G | TUSA | pop
    Kendrick Lamar | Not Like Us | hiphop
    Kendrick Lamar | luther | hiphop
    Kenya Grace | Strangers | dance
    Kylie Minogue | Padam Padam | dance
    Lady Gaga, Bruno Mars | Die With A Smile | pop
    Lady Gaga | Abracadabra | pop
    Lady Gaga | Rain On Me | pop
    Lady Gaga | Stupid Love | pop
    Latto | Big Energy | hiphop
    Laufey | From The Start | pop
    Lauv | Steal the Show | pop
    Lewis Capaldi | Forget Me | pop
    Lil Nas X | MONTERO (Call Me By Your Name) | hiphop
    Lil Nas X | INDUSTRY BABY | hiphop
    Lil Tecca | Ransom | hiphop
    Lil Uzi Vert | Just Wanna Rock | hiphop
    Linkin Park | The Emptiness Machine | rock
    Linkin Park | Heavy Is the Crown | rock
    Lola Young | Messy | pop
    Loreen | Tattoo | pop
    Lost Frequencies | Where Are You Now | dance
    Luke Combs | Fast Car | country
    Machine Gun Kelly, mgk | my ex's best friend | rock
    Machine Gun Kelly, mgk | bloody valentine | rock
    Måneskin | Beggin' | rock
    Måneskin | I WANNA BE YOUR SLAVE | rock
    Manuel Turizo | La Bachata | pop
    Masked Wolf | Astronaut In The Ocean | hiphop
    Master KG | Jerusalema | dance
    Meduza | Tell It to My Heart | dance
    Megan Thee Stallion | Savage | hiphop
    Metro Boomin | Creepin' | hiphop
    Miley Cyrus | Flowers | pop
    Morgan Wallen | Last Night | country
    Morgan Wallen | Wasted On You | country
    Muni Long | Made For Me | soul
    Myles Smith | Stargazing | pop
    Nathan Evans | Wellerman | dance
    NewJeans | Super Shy | pop
    Nicki Minaj | Super Freaky Girl | hiphop
    Nicki Minaj | Barbie World | hiphop
    Noah Kahan | Stick Season | country
    Noah Kahan | Dial Drunk | country
    Oliver Tree | Miss You | pop
    Olivia Dean | Man I Need | pop
    Olivia Rodrigo | drivers license | pop
    Olivia Rodrigo | good 4 u | pop
    Olivia Rodrigo | vampire | pop
    Olivia Rodrigo | deja vu | pop
    Olivia Rodrigo | traitor | pop
    Olivia Rodrigo | bad idea right? | pop
    OneRepublic | I Ain't Worried | pop
    Peggy Gou | (It Goes Like) Nanana | dance
    PinkPantheress | Boy's a liar Pt. 2 | pop
    Playboi Carti | Sky | hiphop
    Polo G | RAPSTAR | hiphop
    Pop Smoke | What You Know Bout Love | hiphop
    Pop Smoke | Dior | hiphop
    Post Malone, Morgan Wallen | I Had Some Help | country
    Post Malone | I Like You (A Happier Song) | hiphop
    Post Malone | Chemical | hiphop
    Powfu | death bed (coffee for your head) | pop
    Purple Disco Machine | Hypnotized | dance
    Purple Disco Machine | Fireworks | dance
    RAYE | Escapism. | soul
    RAYE | WHERE IS MY HUSBAND! | pop
    Regard | Ride It | dance
    Rema | Calm Down | soul
    Riton, Nightcrawlers | Friday | dance
    Roddy Ricch | The Box | hiphop
    ROSÉ, Bruno Mars | APT. | pop
    Sabrina Carpenter | Espresso | pop
    Sabrina Carpenter | Please Please Please | pop
    Sabrina Carpenter | Taste | pop
    Sabrina Carpenter | Manchild | pop
    Sabrina Carpenter | Feather | pop
    Sabrina Carpenter | Nonsense | pop
    Saja Boys | Soda Pop | pop
    Sam Fender | Seventeen Going Under | rock
    Sam Smith, Kim Petras | Unholy | pop
    Shaboozey | A Bar Song (Tipsy) | country
    Shakira | TQG | pop
    Shouse | Love Tonight | dance
    sombr | back to friends | pop
    Stephen Sanchez | Until I Found You | pop
    Steve Lacy | Bad Habit | soul
    SZA | Kill Bill | soul
    SZA | Snooze | soul
    SZA | Good Days | soul
    SZA | Nobody Gets Me | soul
    SZA | Saturn | soul
    Tate McRae | greedy | pop
    Tate McRae | Sports car | pop
    Tate McRae | exes | pop
    Tate McRae | you broke me first | pop
    Taylor Swift | Anti-Hero | pop
    Taylor Swift | cardigan | pop
    Taylor Swift | Fortnight | pop
    Taylor Swift | The Fate of Ophelia | pop
    Taylor Swift | Karma | pop
    Taylor Swift | willow | pop
    Taylor Swift | I Can Do It With a Broken Heart | pop
    Teddy Swims | Lose Control | soul
    The Kid LAROI, Justin Bieber | STAY | pop
    The Kid LAROI | WITHOUT YOU | hiphop
    The Rolling Stones | Angry | rock
    The Weeknd | Blinding Lights | soul
    The Weeknd | Save Your Tears | soul
    The Weeknd | Take My Breath | soul
    The Weeknd | Timeless | soul
    The Weeknd | After Hours | soul
    The Weeknd | In Your Eyes | soul
    Tiësto | The Business | dance
    Tiësto | The Motto | dance
    Tom Odell | Black Friday | pop
    Travis Scott | FE!N | hiphop
    Travis Scott | HIGHEST IN THE ROOM | hiphop
    Tyla | Water | soul
    Victoria Monét | On My Mama | soul
    Wet Leg | Chaise Longue | rock
    Zach Bryan, Kacey Musgraves | I Remember Everything | country
    Zach Bryan | Something in the Orange | country`,
  german: `
    Adel Tawil | Lieder | pop
    Adel Tawil | Ist da jemand | pop
    Alligatoah | Willst du | hiphop
    Andrea Berg | Du hast mich tausendmal belogen | pop
    Andreas Bourani | Auf uns | pop
    Andreas Bourani | Auf anderen Wegen | pop
    Andreas Gabalier | Hulapalu | pop
    AnnenMayKantereit | Pocahontas | rock
    AnnenMayKantereit | Oft gefragt | rock
    AnnenMayKantereit | Barfuß am Klavier | rock
    AnnenMayKantereit | 3. Stock | rock
    Annett Louisan | Das Spiel | pop
    Apache 207 | Roller | hiphop
    Apache 207, Udo Lindenberg | Komet | hiphop
    Apache 207 | 200 km/h | hiphop
    Apache 207 | Fame | hiphop
    Apache 207 | Bläulich | hiphop
    Apache 207 | Breaking Your Heart | hiphop
    Ayliva, Apache 207 | Wunder | pop
    badmómzjay | Survival Mode | hiphop
    BAP | Verdamp lang her | rock
    Beginner, Absolute Beginner | Liebeslied | hiphop
    Böhse Onkelz | Auf gute Freunde | rock
    Bushido | Für immer jung | hiphop
    Bushido | Alles verloren | hiphop
    Bushido | Zeiten ändern dich | hiphop
    Capital Bra | Cherry Lady | hiphop
    Casper | Hinterland | hiphop
    Clueso | Gewinner | pop
    CRO | Easy | hiphop
    CRO | Traum | hiphop
    CRO | Whatever | hiphop
    CRO | Einmal um die Welt | hiphop
    Culcha Candela | Hamma! | hiphop
    Culcha Candela | Monsta | soul
    Deichkind | Remmidemmi (Yippie Yippie Yeah) | dance
    Deichkind | Leider geil | hiphop
    Deichkind | Arbeit nervt | hiphop
    Deichkind | So 'ne Musik | hiphop
    Deichkind | Bück dich hoch | hiphop
    Deichkind | Limit | hiphop
    Die Ärzte | Schrei nach Liebe | rock
    Die Ärzte | Junge | rock
    Die Ärzte | Zu spät | rock
    Die Ärzte | Männer sind Schweine | rock
    Die Ärzte | Westerland | rock
    Die Ärzte | Schunder-Song | rock
    Die Ärzte | Lasse redn | rock
    Die Ärzte | Deine Schuld | rock
    Die Fantastischen Vier, Fanta 4 | Die da!?! | hiphop
    Die Fantastischen Vier, Fanta 4 | Zusammen | hiphop
    Die Fantastischen Vier, Fanta 4 | MfG | hiphop
    Die Fantastischen Vier, Fanta 4 | Troy | hiphop
    Die Fantastischen Vier, Fanta 4 | Sie ist weg | hiphop
    Die Fantastischen Vier, Fanta 4 | Der Picknicker | hiphop
    Die Prinzen | Alles nur geklaut | pop
    Die Prinzen | Millionär | pop
    Die Toten Hosen | Tage wie diese | rock
    Die Toten Hosen | Hier kommt Alex | rock
    Die Toten Hosen | Alles aus Liebe | rock
    Die Toten Hosen | Altes Fieber | rock
    Die Toten Hosen | An Tagen wie diesen | rock
    Die Toten Hosen | Bonnie & Clyde | rock
    Die Toten Hosen | Steh auf, wenn du am Boden bist | rock
    DJ Ötzi | Ein Stern (...der deinen Namen trägt) | pop
    DJ Ötzi | Anton aus Tirol | pop
    DJ Robin, Schürze | Layla | pop
    Echt | Du trägst keine Liebe in dir | rock
    Falco | Rock Me Amadeus | pop
    Falco | Der Kommissar | pop
    Fettes Brot | Jein | hiphop
    Fettes Brot | Nordisch by Nature | hiphop
    Fettes Brot | Emanuela | hiphop
    Fettes Brot | Schwule Mädchen | hiphop
    Fettes Brot | Bettina, zieh dir bitte etwas an | hiphop
    Finch | Abfahrt | hiphop
    Freundeskreis | A-N-N-A | hiphop
    Geier Sturzflug | Bruttosozialprodukt | pop
    Glasperlenspiel | Geiles Leben | pop
    Helene Fischer | Atemlos durch die Nacht | pop | Atemlos
    Helene Fischer | Herzbeben | pop
    Helene Fischer | Achterbahn | pop
    Herbert Grönemeyer | Männer | rock
    Herbert Grönemeyer | Bochum | rock
    Herbert Grönemeyer | Mensch | rock
    Herbert Grönemeyer | Alkohol | rock
    Herbert Grönemeyer | Flugzeuge im Bauch | rock
    Herbert Grönemeyer | Der Weg | rock
    Howard Carpendale | Hello Again | pop
    Hubert Kah | Sternenhimmel | pop
    Ich + Ich | Vom selben Stern | pop
    Ich + Ich | Stark | pop
    Ich + Ich | So soll es bleiben | pop
    Ich + Ich | Pflaster | pop
    Jan Delay | Klar | hiphop
    Jan Delay | Oh Jonny | hiphop
    Johannes Oerding | An guten Tagen | pop
    Joris | Herz über Kopf | pop
    Juli | Perfekte Welle | rock
    Julian Sommer | Dicht im Flieger | pop
    Jürgen Drews | Ein Bett im Kornfeld | pop
    Jürgen Drews | König von Mallorca | pop
    Jürgen Marcus | Eine neue Liebe ist wie ein neues Leben | pop
    Kontra K | Erfolg ist kein Glück | hiphop
    Kraftklub | Songs für Liam | rock
    Kraftklub | Schüsse in die Luft | rock
    Kraftwerk | Das Model | dance
    Kraftwerk | Die Roboter | dance
    Kraftwerk | Autobahn | dance
    Laid Back | Sunshine Reggae | pop
    LEA | Leiser | pop
    LEA | Treppenhaus | pop
    LEA | Immer wenn wir uns sehn | pop
    Lorenz Büffel | Johnny Däpp | pop
    Lou Bega | Gentleman | pop
    Luciano | Beautiful Girl | hiphop
    Madsen | Du schreibst Geschichte | rock
    Marianne Rosenberg | Er gehört zu mir | pop
    Marius Müller-Westernhagen, Westernhagen | Freiheit | rock
    Marius Müller-Westernhagen, Westernhagen | Sexy | rock
    Marius Müller-Westernhagen, Westernhagen | Mit 18 | rock
    Mark Forster | Chöre | pop
    Mark Forster | Übermorgen | pop
    Mark Forster | Sowieso | pop
    Mark Forster | Wir sind groß | pop
    Mark Forster | Flash mich | pop
    Marteria | Lila Wolken | hiphop
    Marteria | Kids (2 Finger an den Kopf) | hiphop
    Marteria | Verstrahlt | hiphop
    Marteria | OMG! | hiphop
    Matthias Reim | Verdammt, ich lieb' Dich | pop
    Matthias Reim | Ich hab' geträumt von dir | pop
    Max Giesinger | 80 Millionen | pop
    Max Giesinger | Wenn sie tanzt | pop
    Mickie Krause | Schatzi schenk mir ein Foto | pop
    Mickie Krause | Geh mal Bier hol'n | pop
    Mickie Krause | Biste braun, kriegste Fraun | pop
    Münchener Freiheit | Ohne dich (schlaf' ich heut' Nacht nicht ein) | pop
    Münchener Freiheit | Tausendmal du | pop
    Namika | Lieblingsmensch | pop
    Namika | Je ne parle pas français | pop
    Nena | 99 Luftballons | pop
    Nena | Irgendwie, irgendwo, irgendwann | pop
    Nena | Leuchtturm | pop
    Nena | Nur geträumt | pop
    Nicole | Ein bißchen Frieden | pop
    Nina Chuba | Wildberry Lillet | hiphop
    Nina Chuba | Mangos mit Chili | pop
    Oimara | Wackelkontakt | pop
    Paul Kalkbrenner | Sky and Sand | dance
    Paul Kalkbrenner | Feed Your Head | dance
    Peter Fox | Haus am See | hiphop
    Peter Fox | Schwarz zu blau | hiphop
    Peter Fox, Inéz | Zukunft Pink | hiphop
    Peter Fox | Alles neu | hiphop
    Peter Fox | Stadtaffe | hiphop
    Peter Maffay | Du | pop
    Peter Maffay | Über sieben Brücken musst du gehn | pop
    Peter Schilling | Major Tom (Völlig losgelöst) | pop
    Peter Schilling | Terra Titanic | rock
    Peter Wackel | Scheiß drauf! (Mallorca ist nur einmal im Jahr) | pop
    Philipp Poisel | Eiserner Steg | country
    RAF Camora, Bonez MC | Palmen aus Plastik | hiphop
    RAF Camora, Bonez MC | Ohne mein Team | hiphop
    RAF Camora, Bonez MC | 500 PS | hiphop
    Rammstein | Du hast | rock
    Rammstein | Sonne | rock
    Rammstein | Engel | rock
    Rammstein | Deutschland | rock
    Rammstein | Ich will | rock
    Rammstein | Mein Herz brennt | rock
    Rammstein | Amerika | rock
    Rammstein | Ohne dich | rock
    Reinhard Mey | Über den Wolken | country
    Revolverheld | Ich lass für dich das Licht an | pop
    Revolverheld | Halt dich an mir fest | pop
    Rio Reiser | König von Deutschland | rock
    Rio Reiser | Junimond | rock
    Roland Kaiser | Santa Maria | pop
    Rosenstolz | Liebe ist alles | pop
    Rosenstolz | Gib mir Sonne | pop
    Sarah Connor | Wie schön Du bist | pop
    Sarah Connor | Vincent | pop
    Scooter | How Much Is the Fish? | dance
    Scooter | Hyper Hyper | dance
    Scooter | Maria (I Like It Loud) | dance
    Scooter | Nessaja | dance
    SDP | Ne Leiche | hiphop
    Seeed | Ding | soul
    Seeed | Augenbling | soul
    Seeed | Dickes B | soul
    Seeed | Aufstehn! | soul
    Seeed | Lass sie gehn | soul
    Shirin David | Bauch Beine Po | hiphop
    Shirin David | Gib ihm | hiphop
    Shirin David | Ich darf das | hiphop
    Sido | Bilder im Kopf | hiphop
    Sido, Mark Forster | Au Revoir | hiphop
    Sido | Mein Block | hiphop
    Sido | Astronaut | hiphop
    Sido | Tausend Tattoos | hiphop
    Sido | Fuffies im Club | hiphop
    Silbermond | Symphonie | rock
    Silbermond | Das Beste | rock
    Silbermond | Irgendwas bleibt | rock
    Ski Aggu | Friesenjung | hiphop
    Ski Aggu | Party Sahne | hiphop
    Söhne Mannheims | Und wenn ein Lied | soul
    Spider Murphy Gang | Skandal im Sperrbezirk | rock
    Sportfreunde Stiller | Ein Kompliment | rock
    Sportfreunde Stiller | Applaus, Applaus | rock
    Sportfreunde Stiller | '54, '74, '90, 2010 | rock
    SXTN | Von Party zu Party | hiphop
    Tim Bendzko | Nur noch kurz die Welt retten | pop
    Tim Bendzko | Hoch | pop
    Tokio Hotel | Durch den Monsun | rock
    Ton Steine Scherben | Keine Macht für Niemand | rock
    Trio | Da Da Da | pop
    Truck Stop | Der wilde wilde Westen | country
    Udo Jürgens | Griechischer Wein | pop
    Udo Jürgens | Ich war noch niemals in New York | pop
    Udo Jürgens | Aber bitte mit Sahne | pop
    Udo Jürgens | Mit 66 Jahren | pop
    Udo Lindenberg | Sonderzug nach Pankow | rock
    Udo Lindenberg | Cello | rock
    Udo Lindenberg | Hinterm Horizont | rock
    Udo Lindenberg | Mein Ding | rock
    Wanda | Bologna | pop
    Wanda | Bussi Baby | pop
    Wincent Weiss | Musik sein | pop
    Wincent Weiss | Feuerwerk | pop
    Wincent Weiss | An Wunder | pop
    Wir sind Helden | Denkmal | rock
    Wir sind Helden | Nur ein Wort | rock
    Wolfgang Petry | Wahnsinn | pop
    Wolfgang Petry | Verlieben, verloren, vergessen, verzeih'n | pop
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
