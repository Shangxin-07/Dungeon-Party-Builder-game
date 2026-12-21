/** Names for new recruits. Add as many as you like. */
export const heroNames: readonly string[] = [
  "Bram",
  "Wren",
  "Ilsa",
  "Torv",
  "Maren",
  "Edric",
  "Sela",
  "Hollis",
  "Juno",
  "Corin",
  "Nessa",
  "Ash",
  "Pell",
  "Rook",
  "Tamsin",
  "Oren",
  // More from §21.
  "Alder",
  "Brenna",
  "Cass",
  "Dagny",
  "Elric",
  "Fern",
  "Garth",
  "Hild",
  "Ivo",
  "Jessa",
  "Kell",
  "Linnet",
  "Mabry",
  "Nim",
  "Odo",
  "Perrin",
  "Quill",
  "Rhosyn",
  "Sten",
  "Tilda",
  "Ulric",
  "Vesna",
  "Wat",
  "Yeva",
];

/** Family names (§21), rolled with a hero's backstory. Add as many as you like. */
export const surnames: readonly string[] = [
  "Ashby",
  "Blackwood",
  "Brack",
  "Cobb",
  "Coldwell",
  "Delve",
  "Dunmore",
  "Fenn",
  "Flint",
  "Garrow",
  "Greaves",
  "Hale",
  "Harrow",
  "Holt",
  "Kettle",
  "Lark",
  "Marsh",
  "Moss",
  "Nettle",
  "Oakes",
  "Pike",
  "Quarry",
  "Reed",
  "Rook",
  "Shale",
  "Slate",
  "Stone",
  "Thatcher",
  "Thorn",
  "Tallow",
  "Vane",
  "Wick",
  "Wilde",
  "Winter",
  "Wren",
  "Yarrow",
];

/** Guild roll. Keep the founding names first and only draw for new arrivals. */
export const campaignNames: readonly string[] = [...new Set([...heroNames, ...`
Aldric Aldwin Alaric Albin Ansel Anselm Arlen Arvid Asger Asmund Audun Athelstan Aelfric Ademar Arne Arnulf Atli Alwin Aedan Aodhan Artair Auberon Athelred Athelric Ambrose Alwyn Ansgar Abelard Aldous
Baldric Bastian Beric Beren Bertram Bjorn Brand Brann Brogan Bryn Brin Baird Beorn Bjarne Bragi Bors Branoc Balin Birk Berengar Bede Birkir Bleddyn Bairn Baldur Burke
Cadoc Cael Cahir Caius Caradoc Carden Caspar Cedric Celyn Ciaran Cian Colm Conan Conall Cormac Corwin Crispin Cyprian Cadfael Cuthbert Caolan Caedmon Calum Cathal Ceolric Cerdic
Dain Darach Darragh Daveth Declan Dermot Dieter Dietrich Donal Donn Drustan Dunstan Duncan Durand Daithi Doran Drest Dugal Dag Eadric Eamon Einar Eldred Elian Emrys Erik Erlend Erwin Ewan Eoghan Eirik Ealdred Edwin Edmund Egil Ethelbert Evander
Faelan Farrel Fenric Fergus Finn Finbar Finlay Florian Folke Frey Fiachra Fintan Fionn Faramund Falk Fergal Fingal Frith Frode
Galen Gareth Garrick Gavin Geralt Gervase Giles Godfrey Godric Gowan Gregor Gunnar Gunther Gwyn Gawain Geraint Gorm Gudmund Guthred Grim Garin Gildas Gillean
Hadrian Hal Halden Halfdan Harald Hakon Hector Henrik Heron Hew Hugh Hugo Huw Hrothgar Hrolf Haldor Hamish Hartwig Helgi Hendrik Hereward Hilmar Holm Hrafn
Idris Ingo Ingvar Ivar Iain Iolo Isen Isidore Iwan Iestyn Jarl Jory Jurgen Jost Jorund Jago Jorvik Kellan Kenric Ketil Kjell Knut Kieran Kester Keir Keld Kol Kormak
Lachlan Leif Leofric Leofwin Lewin Lucan Lorcan Lothar Lugh Llyr Llywelyn Ludo Leodan Lorn Laszlo Lambert Leander Ludolf Lothair Lucius
Magnus Marius Merek Merrick Morgan Murdoch Madoc Malachy Mungo Matthias Morten Mael Morcant Morven Niall Nils Njord Norbert Noll Njal Nestor Nevan
Oisin Olaf Orin Osric Oswin Otto Owain Osgar Oswald Olin Orvar Orrick Ormund Othmar Padrig Piers Pieter Pwyll Percival Phelan Phineas Pippin Pyrrhus Quill
Ragnar Ralf Rand Rasmus Regin Reiner Reinhold Rhys Rian Rolf Ronan Rowan Ruarc Ruairi Rurik Raban Redwald Reynard Rhodri Rudiger Runar
Sigurd Soren Sten Sven Swithun Sayer Severin Silas Steinar Stig Svend Skald Snorri Solvi Sturla Sigebert Sverre Sigmund Sindri
Taliesin Taran Tavish Teague Theodric Thorin Torsten Tristan Tyr Ulric Ulf Uther Valen Vidar Viggo Volund Walden Walter Wilfred Wolfram Wulfric Wystan Yorick
Ada Adela Adelheid Aelfwyn Ailis Aine Aisling Alva Anwen Aoife Arwen Astrid Audhild Asta Aveline Agata Agnes Alba Alfhild Amabel Annora Anora Asa Aude Avra
Beata Beatrix Belinda Berit Beryl Birgit Blaithin Brigid Briony Bronwen Brynhild Bera Bertha Blodwen Branna Briseis Bruna Branwen
Caitriona Caoimhe Caris Catrin Cecily Ceridwen Ciara Clodagh Cora Cordelia Carys Celia Cliona Clothilde Constance
Dara Deirdre Dervla Disa Dorothea Drifa Dunja Eadgyth Edith Eira Elin Elspeth Enid Eowyn Eithne Eleri Elva Emer Erna Estrid Etain Eydis Edel Eilidh Eilis Eluned Elvira Enya Esme Ethel Evadne
Fauna Fenna Fia Fiadh Fiona Fleur Flora Freya Frida Freydis Finola Fionnuala Fulvia Gisela Glenna Grainne Greta Gudrun Gwen Gwyneth Gytha Gyda Gerda Gilda Griselda
Hanna Helga Hilda Hilde Halla Heloise Hedda Hester Hulda Idunn Ingrid Iona Isolde Iseult Isla Isobel Ilse Imogen Ines Inga Irma Irena Ildri
Jorunn Jutta Johanna Katla Kerensa Kira Kirsten Klara Kelda Kara Kora Lark Leona Liesel Linnea Liv Lorelei Lotte Lowri Lucinda Lyra Lys Lenore Lilias Livia Luella
Maeve Mair Mairead Malin Mara Marta Matilda Minna Moira Morag Morgana Morwen Maud Meriel Mette Miren Miriel Muirenn Muriel Myfanwy Nanna Neve Niamh Nora Nuala Nerida Nesta Niniane
Olga Olwen Oona Orla Ottilie Petra Pippa Prudence Ragna Ragnhild Rhea Rhosyn Riona Roisin Rosa Rosalind Runa Ruth Rowena Rhiannon Rosamund Ragnfrid
Sabine Saffron Saga Saoirse Selma Sigrid Signe Sinead Siobhan Solveig Sonja Sunniva Svea Sibyl Sylvie Sorcha Svanhild Sif Siv
Talia Tegan Thora Thyra Una Ursula Valdis Vera Vesna Viola Viveka Winifred Ylva Yrsa Ysolde Yvette Zelda Zofia
`.trim().split(/\s+/)])];
