/**
 * @readonly
 * @enum {string}
 */
export const Role = Object.freeze({

    // General Purpose / Express
    LightExpress: 'branch_express',
    Express: 'express',
    HeavyExpress: 'heavy_express',
    SuperHeavyExpress: 'super_heavy_express',
    UltraHeavyExpress: 'ultra_heavy_express',

    // Freight
    LightFreight: 'branch_freight',
    Freight: 'freight',
    HeavyFreight: 'heavy_freight',
    SuperHeavyFreight: 'super_heavy_freight',
    UltraHeavyFreight: 'ultra_heavy_freight',

    // Railcars
    PassengerRailbusHighCapacity: 'Passenger Railbus High Capacity',
    PassengerRailcarHighCapacity: 'Passenger Railcar High Capacity',
    MailRailcar: 'Mail Railcar',
    FreightRailcar: 'Freight Railcar',

    // Express Railcars
    PassengerRailcarExpress: 'Passenger Railcar Express',
    MailRailcarExpress: 'MailRailcarExpress',

    // InterCity Express
    InterCityExpress: 'InterCity Express',

    // Driving Van Trailers
    DrivingCab: 'Driving Cab',
    PassengerDrivingCab: 'Passenger Driving Cab',
    MailDrivingCab: 'Mail Driving Cab',

    // Gronk!
    Gronk: 'Gronk!',
    Lolz: 'Lolz',

    // Narrow Gauge
    GeneralPurpose: 'universal',

    // Metro
    PassengerVeryHighCapacityUrban: 'Passenger Very High Capacity Urban',
    MailVeryHighCapacityUrban: 'Mail Very High Capacity Urban',

    // Metro Freight
    UrbanFreight: 'Urban Freight'
});
