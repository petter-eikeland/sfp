import { expect, jest } from '@jest/globals';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import { ComponentSet } from '@salesforce/source-deploy-retrieve';
import { ConsoleLogger } from '@flxbl-io/sfp-logger';
import PicklistEnabler from '../../../../src/core/package/deploymentCustomizers/PicklistEnabler';

const FIELD_XML = `<?xml version="1.0" encoding="UTF-8"?>
<CustomField xmlns="http://soap.sforce.com/2006/04/metadata">
    <fullName>Coil__c</fullName>
    <label>Coil</label>
    <type>Picklist</type>
    <valueSet>
        <controllingField>Group__c</controllingField>
        <valueSetDefinition>
            <sorted>false</sorted>
            <value>
                <fullName>A</fullName>
                <default>false</default>
                <label>A</label>
            </value>
            <value>
                <fullName>LS8 30%</fullName>
                <default>false</default>
                <label>LS8 30%</label>
            </value>
        </valueSetDefinition>
        <valueSettings>
            <controllingFieldValue>X</controllingFieldValue>
            <controllingFieldValue>Y</controllingFieldValue>
            <valueName>A</valueName>
        </valueSettings>
        <valueSettings>
            <controllingFieldValue>Y</controllingFieldValue>
            <valueName>LS8 30%</valueName>
        </valueSettings>
    </valueSet>
</CustomField>
`;

describe('PicklistEnabler', () => {
    let packageDir: string;

    beforeEach(() => {
        packageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'picklist-'));
        const fieldsDir = path.join(packageDir, 'main', 'objects', 'Product__c', 'fields');
        fs.mkdirpSync(fieldsDir);
        fs.writeFileSync(path.join(fieldsDir, 'Coil__c.field-meta.xml'), FIELD_XML);
    });

    afterEach(() => fs.removeSync(packageDir));

    it('adds new values containing % and keeps dependent picklist settings', async () => {
        const update = jest.fn(async (record: any) => ({ success: true, id: record.Id }));
        const conn: any = {
            tooling: {
                query: async () => ({
                    records: [{ attributes: { url: '/tooling/sobjects/FieldDefinition/01I000000000001.00N000000000001' } }],
                }),
                sobject: () => ({
                    find: async () => [
                        {
                            Id: '00N000000000001',
                            FullName: 'Product__c.Coil__c',
                            attributes: { type: 'CustomField' },
                            Metadata: {
                                valueSet: {
                                    controllingField: 'Group__c',
                                    valueSetDefinition: {
                                        value: [
                                            { valueName: 'A', label: 'A', default: false },
                                            { valueName: 'LS8 50%', label: 'LS8 50%', default: false },
                                        ],
                                    },
                                    valueSettings: [{ controllingFieldValue: ['X', 'Y'], valueName: 'A' }],
                                },
                            },
                        },
                    ],
                    update,
                }),
            },
        };

        await new PicklistEnabler().execute(
            { isPickListsFound: true, packageDescriptor: {} } as any,
            ComponentSet.fromSource(packageDir),
            { getConnection: () => conn } as any,
            new ConsoleLogger(),
            {} as any
        );

        expect(update).toHaveBeenCalledTimes(1);
        const valueSet = (update.mock.calls[0][0] as any).Metadata.valueSet;
        expect(valueSet.valueSetDefinition.value).toEqual([
            { fullName: 'A', default: 'false', label: 'A' },
            { fullName: 'LS8 30%', default: 'false', label: 'LS8 30%' },
        ]);
        expect(valueSet.valueSettings).toEqual([
            { controllingFieldValue: ['X', 'Y'], valueName: 'A' },
            { controllingFieldValue: ['Y'], valueName: 'LS8 30%' },
        ]);
    });
});
