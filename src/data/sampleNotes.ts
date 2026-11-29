import type { LearningProfile } from '../types/study';

export interface SampleNotePreset {
  id: string;
  label: string;
  topicTitle: string;
  profile: LearningProfile;
  notes: string;
}

export const SAMPLE_NOTES: SampleNotePreset[] = [
  {
    id: 'class3-plants',
    label: 'Class 3 · Parts of a Plant',
    topicTitle: 'Parts of a Plant and Their Jobs',
    profile: {
      educationLevel: 'Class 3',
      examType: 'School Examination',
      subject: 'Science',
      preferredLanguage: 'English',
    },
    notes: `Plants are living things that grow in soil. Every plant has main parts that help it stay alive and grow.
1. Roots: Roots grow under the ground. They hold the plant firmly in the soil and drink up water and minerals from the earth.
2. Stem: The stem is like a strong pipe that holds the plant upright. It carries water from the roots to the leaves and flowers.
3. Leaves: Leaves are usually green and act like the kitchen of the plant. Using sunlight, air, and water, leaves make food for the plant.
4. Flowers: Flowers are colourful and smell nice. They attract bees and butterflies and later turn into fruits.
5. Fruits and Seeds: Fruits protect the seeds inside them. When seeds fall into soil and get water and sunlight, new baby plants grow.`,
  },
  {
    id: 'class10-photosynthesis',
    label: 'Class 10 · Photosynthesis & Respiration',
    topicTitle: 'Autotrophic Nutrition & Photosynthesis',
    profile: {
      educationLevel: 'Class 10',
      examType: 'School Examination',
      subject: 'Biology',
      preferredLanguage: 'English',
    },
    notes: `Photosynthesis is the biochemical process by which autotrophs such as green plants, algae, and certain bacteria convert light energy into chemical energy.
Equation: 6CO2 + 12H2O --(Sunlight & Chlorophyll)--> C6H12O6 + 6O2 + 6H2O.
Three main events occur during photosynthesis:
1. Absorption of light energy by chlorophyll present in chloroplasts.
2. Conversion of light energy into chemical energy and splitting of water molecules (photolysis) into hydrogen and oxygen.
3. Reduction of carbon dioxide to carbohydrates (glucose).
Stomata are tiny pores on the surface of leaves that regulate gaseous exchange (intake of CO2 and release of O2) and transpiration. Guard cells control the opening and closing of stomata by absorbing or losing water.
Excess glucose produced is stored in plants in the form of starch.`,
  },
  {
    id: 'btech-dbms',
    label: 'College · DBMS Normalization',
    topicTitle: 'Database Normalization (1NF, 2NF, 3NF, BCNF)',
    profile: {
      educationLevel: 'Undergraduate',
      examType: 'College Examination',
      subject: 'Computer Science',
      preferredLanguage: 'English',
    },
    notes: `Database normalization is the systematic process of structuring a relational database to minimize data redundancy and eliminate insertion, update, and deletion anomalies.
First Normal Form (1NF): Every attribute must hold atomic (indivisible) values, and there must be no repeating groups or multi-valued attributes.
Second Normal Form (2NF): The relation must be in 1NF, and every non-prime attribute must be fully functionally dependent on the entire primary key (no partial dependencies on a composite key).
Third Normal Form (3NF): The relation must be in 2NF, and there must be no transitive functional dependency where a non-prime attribute depends on another non-prime attribute (if X -> Y, either X is a superkey or Y is a prime attribute).
Boyce-Codd Normal Form (BCNF): A stricter form of 3NF where for every non-trivial functional dependency X -> Y, X must be a superkey of the relation.`,
  },
  {
    id: 'upsc-indus',
    label: 'UPSC · Indus Valley Civilization',
    topicTitle: 'Harappan Urban Planning & Economy',
    profile: {
      educationLevel: 'Postgraduate',
      examType: 'UPSC',
      subject: 'History',
      preferredLanguage: 'English',
    },
    notes: `The Indus Valley Civilization (c. 2600–1900 BCE during its Mature Harappan phase) represents South Asia's first urban culture, spanning sites such as Harappa, Mohenjo-daro, Dholavira, Lothal, and Kalibangan.
Urban Planning: Cities followed a grid-iron street layout intersecting at right angles. Most cities were divided into an elevated western Citadel (housing public structures like the Great Bath and Granaries) and a larger Lower Town for residential quarters. Standardized baked bricks in a 1:2:4 ratio were widely used.
Drainage System: Covered street drains built with brick and gypsum mortar connected to household soak pits, indicating strong municipal governance.
Economy and Trade: Agriculture relied on wheat, barley, sesame, and early cotton cultivation. Craft specialization included bead-making (Chanhudaro), shell working, and bronze metallurgy. Maritime trade with Mesopotamia (referred to as Meluhha in Akkadian texts) operated through dockyards like Lothal, corroborated by standardized cubical chert weights and steatite seals.`,
  },
];
