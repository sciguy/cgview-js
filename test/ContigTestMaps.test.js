import {readFileSync} from 'fs';
import {resolve} from 'path';
import {createContext, runInContext} from 'vm';

test('the full GenBank map imports the three wrapped CDS shown in the compact fixture', () => {
  const testPage = resolve(__dirname, '../docs/test');
  const browser = createContext({});
  for (const asset of ['maps.js', '../scripts/CGParse.min.js']) {
    runInContext(readFileSync(resolve(testPage, asset), 'utf8'), browser, {filename: asset});
  }

  const full = browser.maps.gcf_002285535_2_genbank;
  const compact = browser.maps.gcf_002285535_2;
  expect(full).toMatchObject({type: 'contigs', format: 'genbank'});
  expect(compact.type).toBe('contigs');
  const genbank = readFileSync(resolve(testPage, full.url), 'utf8');
  const fixture = JSON.parse(readFileSync(resolve(testPage, compact.url), 'utf8')).cgview;
  const builder = new browser.CGParse.CGViewBuilder(genbank, {logToConsole: false});
  const {version, sequence, features, tracks} = builder.toJSON().cgview;

  expect(version).toBe('1.9.0');
  expect(tracks[0]).toMatchObject({dataType: 'feature', position: 'around'});
  expect(sequence.contigs.map(c => c.seq.length)).toEqual([2063454, 15154, 4723, 3972, 2945]);
  expect(sequence.contigs.map(c => [c.name, c.topology])).toEqual(
    fixture.sequence.contigs.map(c => [c.name, c.topology])
  );
  const wrappedCDS = features.filter(({type, locations}) =>
    type === 'CDS' && locations && locations[0][0] > locations.at(-1)[1]
  );
  expect(wrappedCDS.map(f => [f.qualifiers.locus_tag, f.contig, f.strand, f.locations])).toEqual(
    fixture.features.map(f => [f.name, f.contig, f.strand, f.locations])
  );
});
